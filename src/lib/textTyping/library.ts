import { MAX_FILE_BYTES } from "./decode";
import { normalizeText } from "./normalize";
import { queryTerms, textMatches } from "./search";
import { graphemes } from "./segment";

export type TextSource = "paste" | "file" | "mcp";

export type TextSummary = {
	id: string;
	title: string;
	source: TextSource;
	bytes: number;
	graphemes: number;
	createdAt: number;
	lastPracticedAt: number | null;
};

export type TextRecord = TextSummary & { content: string };

export type AddTextInput = {
	content: string;
	source: TextSource;
	/** Shown in the library; by default the file name, or the first line. */
	title?: string;
	fileName?: string;
};

export type AddTextResult =
	| { ok: true; text: TextSummary; duplicate: boolean }
	| { ok: false; reason: "blank" | "too-large" | "library-full" };

/** What may change in a saved text. A missing field stays as it is. */
export type TextPatch = { title?: string; content?: string };

export type UpdateTextResult =
	| { ok: true; text: TextSummary }
	| {
			ok: false;
			reason: "not-found" | "blank" | "too-large" | "duplicate" | "library-full";
	  };

export type LibraryUsage = { count: number; bytes: number };

/** The library holds at most this many texts and bytes, shown to the learner as a usage meter. */
export const MAX_TEXTS = 500;
export const MAX_LIBRARY_BYTES = 50 * 1024 * 1024;
export const TITLE_MAX = 60;

/**
 * The learner's texts. The page only talks to this interface, so the same screens work over SQLite
 * (desktop and Android), over memory (the browser demo) and, later, for an assistant through MCP.
 */
export interface TextLibrary {
	add(input: AddTextInput): Promise<AddTextResult>;
	/** Newest first; never includes the text itself. */
	list(): Promise<TextSummary[]>;
	get(id: string): Promise<TextRecord | null>;
	rename(id: string, title: string): Promise<boolean>;
	/**
	 * Changes a text's title and/or content. New content is cleaned like any text, must not be
	 * blank, and must not equal another saved text. Keeps when it was last practised.
	 */
	update(id: string, patch: TextPatch): Promise<UpdateTextResult>;
	remove(id: string): Promise<boolean>;
	/** Removes these texts in one step, all or none (their typing runs stay, unlinked); returns how many. */
	removeMany(ids: readonly string[]): Promise<number>;
	removeAll(): Promise<number>;
	/** The ids of the texts whose title or content has every word of the query (see `search.ts`). */
	search(query: string): Promise<string[]>;
	/** Notes that the text was practised (only called while practice history is on). */
	markPracticed(id: string, at: number): Promise<void>;
	usage(): Promise<LibraryUsage>;
}

/** `my-notes.txt` becomes "my-notes"; without a name the first line, cut to a readable length. */
export function deriveTitle(content: string, fileName?: string, title?: string): string {
	const trimmed = (value: string) => {
		const parts = graphemes(value.replace(/\s+/g, " ").trim());
		return parts.length > TITLE_MAX
			? `${parts.slice(0, TITLE_MAX - 1).join("")}…`
			: parts.join("");
	};
	const explicit = title ? trimmed(title) : "";
	if (explicit !== "") return explicit;
	const name = fileName ? trimmed(fileName.replace(/\.[^./\\]{1,8}$/, "")) : "";
	if (name !== "") return name;
	return trimmed(content.split("\n").find((line) => line.trim() !== "") ?? "") || "Untitled";
}

/** What `add` checks before any storage is touched: cleaning, emptiness and the per-text size. */
export function prepareText(
	input: AddTextInput,
):
	| { ok: true; content: string; title: string; bytes: number; graphemes: number }
	| { ok: false; reason: "blank" | "too-large" } {
	const content = normalizeText(input.content);
	if (content === "") return { ok: false, reason: "blank" };
	const bytes = new TextEncoder().encode(content).length;
	if (bytes > MAX_FILE_BYTES) return { ok: false, reason: "too-large" };
	return {
		ok: true,
		content,
		title: deriveTitle(content, input.fileName, input.title),
		bytes,
		graphemes: graphemes(content).length,
	};
}

export function newId(): string {
	if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
	return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
		const r = Math.floor(Math.random() * 16);
		return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
	});
}

/** A library that lives in memory: the browser demo, and tests of the screens. */
export function createMemoryLibrary(
	options: { now?: () => number; uuid?: () => string } = {},
): TextLibrary {
	const now = options.now ?? Date.now;
	const uuid = options.uuid ?? newId;
	const records = new Map<string, TextRecord>();
	const summary = ({ content: _content, ...rest }: TextRecord): TextSummary => rest;
	return {
		async add(input) {
			const prepared = prepareText(input);
			if (!prepared.ok) return prepared;
			const same = [...records.values()].find(
				(record) => record.content === prepared.content,
			);
			if (same) return { ok: true, text: summary(same), duplicate: true };
			const usage = [...records.values()].reduce((sum, record) => sum + record.bytes, 0);
			if (records.size >= MAX_TEXTS || usage + prepared.bytes > MAX_LIBRARY_BYTES) {
				return { ok: false, reason: "library-full" };
			}
			const record: TextRecord = {
				id: uuid(),
				title: prepared.title,
				source: input.source,
				content: prepared.content,
				bytes: prepared.bytes,
				graphemes: prepared.graphemes,
				createdAt: now(),
				lastPracticedAt: null,
			};
			records.set(record.id, record);
			return { ok: true, text: summary(record), duplicate: false };
		},
		async list() {
			return [...records.values()].map(summary).sort((a, b) => b.createdAt - a.createdAt);
		},
		async get(id) {
			return records.get(id) ?? null;
		},
		async rename(id, title) {
			const record = records.get(id);
			if (!record || title.trim() === "") return false;
			records.set(id, { ...record, title: deriveTitle("", undefined, title) });
			return true;
		},
		async update(id, patch) {
			const record = records.get(id);
			if (!record) return { ok: false, reason: "not-found" };
			let next = record;
			if (patch.content !== undefined) {
				const prepared = prepareText({ content: patch.content, source: record.source });
				if (!prepared.ok) return prepared;
				if (
					[...records.values()].some((r) => r.id !== id && r.content === prepared.content)
				) {
					return { ok: false, reason: "duplicate" };
				}
				const others = [...records.values()].reduce(
					(sum, r) => (r.id === id ? sum : sum + r.bytes),
					0,
				);
				if (others + prepared.bytes > MAX_LIBRARY_BYTES) {
					return { ok: false, reason: "library-full" };
				}
				next = {
					...next,
					content: prepared.content,
					bytes: prepared.bytes,
					graphemes: prepared.graphemes,
				};
			}
			if (patch.title !== undefined && patch.title.trim() !== "") {
				next = { ...next, title: deriveTitle("", undefined, patch.title) };
			}
			records.set(id, next);
			return { ok: true, text: summary(next) };
		},
		async remove(id) {
			return records.delete(id);
		},
		async removeMany(ids) {
			let removed = 0;
			for (const id of new Set(ids)) if (records.delete(id)) removed++;
			return removed;
		},
		async search(query) {
			const terms = queryTerms(query);
			return [...records.values()]
				.filter((record) => textMatches(record.title, record.content, terms))
				.map((record) => record.id);
		},
		async removeAll() {
			const count = records.size;
			records.clear();
			return count;
		},
		async markPracticed(id, at) {
			const record = records.get(id);
			if (record) records.set(id, { ...record, lastPracticedAt: at });
		},
		async usage() {
			return {
				count: records.size,
				bytes: [...records.values()].reduce((sum, record) => sum + record.bytes, 0),
			};
		},
	};
}
