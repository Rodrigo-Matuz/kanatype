import {
	deriveTitle,
	prepareText,
	type TextLibrary,
	type TextSummary,
} from "@/lib/textTyping/library";
import { normalizeTyped } from "@/lib/textTyping/normalize";
import { graphemes } from "@/lib/textTyping/segment";
import {
	type Ask,
	confirmed,
	done,
	fail,
	isObject,
	Problem,
	strings,
	type TextEdit,
	type ToolOutcome,
	text,
	whole,
} from "./tools";

/**
 * What an AI assistant can do with the learner's texts (the texts they type in the Text page):
 * see the list, read one, add one, change one (replace a passage, add to the end, or rewrite it)
 * and delete some. The learner sees every change before it is saved, unless they chose "Always allow". When a text was last practised, and every typing run, stay private.
 */
export const TEXT_METHODS = [
	"list_texts",
	"get_text",
	"add_text",
	"update_text",
	"delete_texts",
] as const;
/** The names of the text tools, from `TEXT_METHODS`. */
export type TextMethod = (typeof TEXT_METHODS)[number];

/** How much of a text one `get_text` call returns, in characters as the learner counts them. */
export const DEFAULT_READ = 20_000;
/** The most characters one `get_text` call returns; a larger `limit` is cut to this. */
export const MAX_READ = 100_000;
/** How much of an added text the confirmation spells out. */
export const PREVIEW_CHARS = 300;
/** How much of one edit's old and new wording the confirmation shows, and how many edits. */
export const EDIT_CHARS = 200;
/**
 * The most replacements one `update_text` call may carry; a longer list is refused as `bad_params`.
 */
export const MAX_REPLACEMENTS = 50;
/**
 * How many edits the `update_text` confirmation lists; the rest are only counted in `moreEdits`.
 */
export const SHOWN_EDITS = 8;
/** How many titles a deletion's confirmation names, and how many ids one call may carry. */
export const SHOWN_DELETIONS = 8;
/** The most ids a `delete_texts` call may list; a longer list is refused as `bad_params`. */
export const MAX_DELETIONS = 200;

/**
 * The text cut to `max` characters as the learner counts them (graphemes), with "…" added when it
 * was cut; shorter text is returned as it is.
 */
const clip = (value: string, max: number) => {
	const parts = graphemes(value);
	return parts.length > max ? `${parts.slice(0, max).join("")}…` : value;
};

/** How many times `part` is in `whole`, without counting overlaps. */
function occurrences(whole: string, part: string): number {
	let count = 0;
	for (let at = whole.indexOf(part); at !== -1; at = whole.indexOf(part, at + part.length)) {
		count++;
	}
	return count;
}

/**
 * What an assistant reads of a text in the list: its id, title and length in characters, never the
 * content.
 */
const listed = (summary: TextSummary) => ({
	id: summary.id,
	title: summary.title,
	characters: summary.graphemes,
});

/**
 * Runs one text tool request and returns its outcome. Never throws: bad parameters give
 * `bad_params` and any other error gives `failed`. `add_text`, `update_text` and `delete_texts` go
 * through `ask` first unless `alwaysAllow` is set, and nothing is changed when the learner does
 * not allow it. `get_text` reads a page of characters from `offset`; `update_text` takes either
 * the whole new `content` or `replacements` (each `find` must occur exactly once) and `append`,
 * and gives `changed: false` without asking when nothing would differ.
 */
export async function runTextTool(
	library: TextLibrary,
	method: TextMethod,
	params: unknown,
	ask: Ask,
	alwaysAllow: boolean,
): Promise<ToolOutcome> {
	try {
		const input = params === undefined || params === null ? {} : params;
		if (!isObject(input)) throw new Problem("The parameters must be an object.");
		switch (method) {
			case "list_texts": {
				const all = await library.list();
				return done({ total: all.length, texts: all.map(listed) });
			}
			case "get_text": {
				const id = text(input, "id", 200);
				if (!id) throw new Problem('"id" is required (read it with list_texts).');
				const requested = whole(input, "limit", 0);
				const limit = Math.min(MAX_READ, requested === 0 ? DEFAULT_READ : requested);
				const offset = whole(input, "offset", 0);
				const record = await library.get(id);
				if (!record) return fail("not_found", "There is no text with that id.");
				const parts = graphemes(record.content);
				const end = Math.min(parts.length, offset + limit);
				const page = parts.slice(offset, end).join("");
				return done({
					id: record.id,
					title: record.title,
					characters: parts.length,
					offset,
					returned: Math.max(0, end - offset),
					nextOffset: end < parts.length ? end : null,
					content: page,
				});
			}
			case "add_text": {
				const prepared = prepareText({
					content: text(input, "content", 4_000_000),
					title: text(input, "title", 1000),
					source: "mcp",
				});
				if (!prepared.ok) {
					throw new Problem(
						prepared.reason === "blank"
							? '"content" is empty.'
							: "The text is too large (at most 2 MB).",
					);
				}
				const parts = graphemes(prepared.content);
				const refused = await confirmed(
					ask,
					{
						kind: "add_text",
						text: {
							title: prepared.title,
							characters: parts.length,
							preview: parts.slice(0, PREVIEW_CHARS).join(""),
							cut: parts.length > PREVIEW_CHARS,
						},
					},
					alwaysAllow,
				);
				if (refused) return refused;
				const result = await library.add({
					content: prepared.content,
					title: prepared.title,
					source: "mcp",
				});
				if (!result.ok) {
					return fail(
						"conflict",
						"KanaType's text library is full, so the text was not added.",
					);
				}
				return done({
					added: !result.duplicate,
					alreadyThere: result.duplicate,
					id: result.text.id,
					title: result.text.title,
					characters: result.text.graphemes,
				});
			}
			case "delete_texts": {
				const ids = [...new Set(strings(input, "ids", MAX_DELETIONS))];
				if (ids.length === 0) throw new Problem('"ids" must list at least one text id.');
				const byId = new Map(
					(await library.list()).map((summary) => [summary.id, summary]),
				);
				const found = ids.filter((id) => byId.has(id));
				const missing = ids.filter((id) => !byId.has(id));
				if (found.length === 0) return fail("not_found", "None of those ids is a text.");
				const refused = await confirmed(
					ask,
					{
						kind: "delete_text",
						total: found.length,
						// Titles and sizes only: the content of a text being deleted is not shown or sent.
						sample: found.slice(0, SHOWN_DELETIONS).map((id) => {
							const summary = byId.get(id) as TextSummary;
							return { title: summary.title, characters: summary.graphemes };
						}),
					},
					alwaysAllow,
				);
				if (refused) return refused;
				const deleted = await library.removeMany(found);
				return done({ deleted, notFound: missing });
			}
			case "update_text": {
				const id = text(input, "id", 200);
				if (!id) throw new Problem('"id" is required (read it with list_texts).');
				const newTitle = text(input, "title", 1000);
				const rewrite = text(input, "content", 4_000_000);
				const append = text(input, "append", 4_000_000);
				const list = input.replacements;
				if (list !== undefined && list !== null && !Array.isArray(list)) {
					throw new Problem('"replacements" must be a list.');
				}
				const replacements = Array.isArray(list) ? list : [];
				if (replacements.length > MAX_REPLACEMENTS) {
					throw new Problem(`Use at most ${MAX_REPLACEMENTS} replacements in one call.`);
				}
				if (rewrite !== "" && (append !== "" || replacements.length > 0)) {
					throw new Problem(
						'Send either "content" (the whole new text) or "replacements" and "append", not both.',
					);
				}
				if (
					newTitle === "" &&
					rewrite === "" &&
					append === "" &&
					replacements.length === 0
				) {
					throw new Problem(
						'Nothing to change: give a "title", new "content", "replacements" or "append".',
					);
				}
				const record = await library.get(id);
				if (!record) return fail("not_found", "There is no text with that id.");

				let content = record.content;
				const edits: TextEdit[] = [];
				if (rewrite !== "") {
					content = rewrite;
					edits.push({
						kind: "rewrite",
						preview: clip(normalizeTyped(rewrite), PREVIEW_CHARS),
					});
				}
				replacements.forEach((item, index) => {
					const where = `Replacement ${index + 1}`;
					if (!isObject(item)) throw new Problem(`${where} must be an object.`);
					const find = normalizeTyped(text(item, "find", 1_000_000));
					const replace = normalizeTyped(text(item, "replace", 1_000_000));
					if (find === "") throw new Problem(`${where}: "find" is empty.`);
					const count = occurrences(content, find);
					if (count === 0) {
						throw new Problem(
							`${where}: the text to find is not in the text. It must match exactly, including spaces and line breaks; read the text with get_text first.`,
						);
					}
					if (count > 1) {
						throw new Problem(
							`${where}: the text to find appears ${count} times. Include more of the words around it so it appears once.`,
						);
					}
					const at = content.indexOf(find);
					content = content.slice(0, at) + replace + content.slice(at + find.length);
					edits.push({
						kind: "replace",
						from: clip(find, EDIT_CHARS),
						to: clip(replace, EDIT_CHARS),
					});
				});
				if (append !== "") {
					content = `${content}\n${normalizeTyped(append)}`;
					edits.push({
						kind: "append",
						text: clip(normalizeTyped(append), PREVIEW_CHARS),
					});
				}

				const prepared = prepareText({
					content,
					source: record.source,
					title: record.title,
				});
				if (!prepared.ok) {
					throw new Problem(
						prepared.reason === "blank"
							? "That would leave the text empty."
							: "The text would be too large (at most 2 MB).",
					);
				}
				const retitled =
					newTitle === "" ? record.title : deriveTitle("", undefined, newTitle);
				if (prepared.content === record.content && retitled === record.title) {
					return done({ changed: false });
				}
				const refused = await confirmed(
					ask,
					{
						kind: "update_text",
						title: record.title,
						newTitle: retitled === record.title ? null : retitled,
						before: record.graphemes,
						after: prepared.graphemes,
						edits:
							prepared.content === record.content ? [] : edits.slice(0, SHOWN_EDITS),
						moreEdits:
							prepared.content === record.content
								? 0
								: Math.max(0, edits.length - SHOWN_EDITS),
					},
					alwaysAllow,
				);
				if (refused) return refused;
				const saved = await library.update(id, {
					title: retitled === record.title ? undefined : retitled,
					content: prepared.content === record.content ? undefined : prepared.content,
				});
				if (saved.ok) {
					return done({
						changed: true,
						id,
						title: saved.text.title,
						characters: saved.text.graphemes,
					});
				}
				return fail(
					saved.reason === "not-found" ? "not_found" : "conflict",
					saved.reason === "duplicate"
						? "Another text already has exactly this content."
						: saved.reason === "not-found"
							? "The text was removed in the meantime."
							: "KanaType's text library is full, so the text was not changed.",
				);
			}
		}
	} catch (error) {
		if (error instanceof Problem) return fail("bad_params", error.message);
		return fail("failed", "KanaType could not do that.");
	}
}
