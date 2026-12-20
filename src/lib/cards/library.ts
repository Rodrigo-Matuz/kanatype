import { newId } from "@/lib/core/id";
import { type CardMemory, NEW_MEMORY } from "./memory";
import type { ParsedCard } from "./parse";

/** A card as the app uses it. */
export type CardRecord = {
	id: string;
	/** Deck path, outermost first; empty = no deck. */
	deck: string[];
	front: string;
	/** Accepted answers; empty for a simple card (front only). */
	answers: string[];
	tags: string[];
	createdAt: number;
	memory: CardMemory;
};

/**
 * A deck as listed in the library: computed from the cards each time, not stored. `path` is the
 * deck path, outermost first.
 */
export type DeckSummary = {
	path: string[];
	/** Cards directly in this deck. */
	cards: number;
	/** Cards in this deck and every deck inside it. */
	total: number;
};

/** How many of the cards given to `addMany` were added, were already there, or were left out. */
export type AddCardsResult = {
	added: number;
	/** Already in the library (same deck, front and answers). */
	duplicates: number;
	/** Not added because the library is full. */
	skipped: number;
};

/**
 * The changes `update` applies to a card. A field left out keeps its current value; the card's
 * memory is not part of it.
 */
export type CardPatch = {
	front?: string;
	answers?: string[];
	deck?: string[];
	tags?: string[];
};

/**
 * Which cards `list` returns. A field left out does not restrict the result, so an empty filter
 * gives every card.
 */
export type CardFilter = {
	/** A deck path; its sub-decks are included. */
	deck?: readonly string[];
	tag?: string;
};

/**
 * How many cards the library holds and how much room they take: `bytes` adds up `cardBytes` for
 * each card (UTF-8 bytes of the front and answers; deck, tags and memory are not counted).
 */
export type CardUsage = { count: number; bytes: number };

/** The library holds at most this many cards. */
export const MAX_LIBRARY_CARDS = 20_000;

/**
 * The learner's cards. Pages talk to this interface, so the same screens work over SQLite
 * (desktop and Android), over memory (the browser demo) and, later, for an assistant through MCP.
 */
export interface CardLibrary {
	addMany(cards: readonly ParsedCard[]): Promise<AddCardsResult>;
	/** Oldest first, with each card's memory. */
	list(filter?: CardFilter): Promise<CardRecord[]>;
	decks(): Promise<DeckSummary[]>;
	tags(): Promise<string[]>;
	/** How many cards there are, without reading them. */
	count(): Promise<number>;
	/** The cards with these ids, each with its memory, in the order asked; unknown ids are skipped. */
	getMany(ids: readonly string[]): Promise<CardRecord[]>;
	/** False when there is no such card, or the change would make it a copy of another. */
	update(id: string, patch: CardPatch): Promise<boolean>;
	remove(id: string): Promise<boolean>;
	/** Removes these cards in one step, all or none; returns how many there were. */
	removeMany(ids: readonly string[]): Promise<number>;
	/** Removes a deck's cards and its sub-decks' cards; returns how many. */
	removeDeck(path: readonly string[]): Promise<number>;
	removeAll(): Promise<number>;
	saveMemory(id: string, memory: CardMemory): Promise<void>;
	/** Forgets how well every card is known; the cards stay. */
	resetMemory(): Promise<void>;
	usage(): Promise<CardUsage>;
}

/**
 * What joins the parts of a deck path into a deck key. The same `::` separates deck levels in the
 * card file format.
 */
export const DECK_SEPARATOR = "::";

/** A deck path as one string, its parts joined with `::`; the empty path gives "". */
export function deckKey(path: readonly string[]): string {
	return path.join(DECK_SEPARATOR);
}

/** The parts of a deck key, split on `::`; "" gives the empty path. */
export function deckPath(key: string): string[] {
	return key === "" ? [] : key.split(DECK_SEPARATOR);
}

/** True when the card's deck is `path` or inside it. */
export function inDeck(cardDeck: string, path: readonly string[]): boolean {
	const key = deckKey(path);
	return key === "" || cardDeck === key || cardDeck.startsWith(key + DECK_SEPARATOR);
}

/** What makes two cards the same card: where they are, what they ask and what they accept. */
export function contentKey(
	deck: readonly string[],
	front: string,
	answers: readonly string[],
): string {
	return [deckKey(deck), front, answers.join("\u0001")].join("\u0000");
}

const encoder = new TextEncoder();

/**
 * How many UTF-8 bytes a card takes: its front plus its answers written as a JSON list. Used to
 * add up the size of the library.
 */
export function cardBytes(front: string, answers: readonly string[]): number {
	return encoder.encode(front + JSON.stringify(answers)).length;
}

/** The decks that exist, from each card's deck key: every deck and every deck above it. */
export function summarizeDecks(counts: ReadonlyMap<string, number>): DeckSummary[] {
	const totals = new Map<string, { cards: number; total: number }>();
	const slot = (key: string) => {
		let entry = totals.get(key);
		if (!entry) {
			entry = { cards: 0, total: 0 };
			totals.set(key, entry);
		}
		return entry;
	};
	for (const [key, count] of counts) {
		if (key === "") continue;
		slot(key).cards += count;
		const path = deckPath(key);
		for (let depth = 1; depth <= path.length; depth++) {
			slot(deckKey(path.slice(0, depth))).total += count;
		}
	}
	const compare = (a: string[], b: string[]): number => {
		for (let i = 0; i < Math.min(a.length, b.length); i++) {
			const order = a[i].localeCompare(b[i]);
			if (order !== 0) return order;
		}
		return a.length - b.length;
	};
	return [...totals.entries()]
		.map(([key, value]) => ({ path: deckPath(key), ...value }))
		.sort((a, b) => compare(a.path, b.path));
}

/** A library kept in memory: the browser demo, and the reference the SQLite one is tested against. */
export function createMemoryCardLibrary(
	options: { now?: () => number; uuid?: () => string } = {},
): CardLibrary {
	const now = options.now ?? Date.now;
	const uuid = options.uuid ?? newId;
	type Row = Omit<CardRecord, "memory"> & { key: string; memory: CardMemory | null };
	let rows: Row[] = [];

	const toRecord = (row: Row): CardRecord => ({
		id: row.id,
		deck: [...row.deck],
		front: row.front,
		answers: [...row.answers],
		tags: [...row.tags],
		createdAt: row.createdAt,
		memory: row.memory
			? { ...row.memory, times: [...row.memory.times] }
			: { ...NEW_MEMORY, times: [] },
	});

	return {
		async addMany(cards) {
			const result: AddCardsResult = { added: 0, duplicates: 0, skipped: 0 };
			const keys = new Set(rows.map((row) => row.key));
			for (const card of cards) {
				const key = contentKey(card.deck, card.front, card.answers);
				if (keys.has(key)) {
					result.duplicates++;
					continue;
				}
				if (rows.length >= MAX_LIBRARY_CARDS) {
					result.skipped++;
					continue;
				}
				keys.add(key);
				rows.push({
					id: uuid(),
					deck: [...card.deck],
					front: card.front,
					answers: [...card.answers],
					tags: [...card.tags],
					createdAt: now(),
					key,
					memory: null,
				});
				result.added++;
			}
			return result;
		},
		async list(filter = {}) {
			return rows
				.filter((row) => !filter.deck || inDeck(deckKey(row.deck), filter.deck))
				.filter((row) => !filter.tag || row.tags.includes(filter.tag))
				.map(toRecord);
		},
		async count() {
			return rows.length;
		},
		async getMany(ids) {
			const byId = new Map(rows.map((row) => [row.id, row]));
			return [...new Set(ids)].flatMap((id) => {
				const row = byId.get(id);
				return row ? [toRecord(row)] : [];
			});
		},
		async decks() {
			const counts = new Map<string, number>();
			for (const row of rows)
				counts.set(deckKey(row.deck), (counts.get(deckKey(row.deck)) ?? 0) + 1);
			return summarizeDecks(counts);
		},
		async tags() {
			return [...new Set(rows.flatMap((row) => row.tags))].sort();
		},
		async update(id, patch) {
			const row = rows.find((candidate) => candidate.id === id);
			if (!row) return false;
			const next = {
				front: patch.front ?? row.front,
				answers: patch.answers ?? row.answers,
				deck: patch.deck ?? row.deck,
				tags: patch.tags ?? row.tags,
			};
			const key = contentKey(next.deck, next.front, next.answers);
			if (rows.some((other) => other.id !== id && other.key === key)) return false;
			Object.assign(row, next, { key });
			return true;
		},
		async remove(id) {
			const before = rows.length;
			rows = rows.filter((row) => row.id !== id);
			return rows.length < before;
		},
		async removeMany(ids) {
			const doomed = new Set(ids);
			const before = rows.length;
			rows = rows.filter((row) => !doomed.has(row.id));
			return before - rows.length;
		},
		async removeDeck(path) {
			const before = rows.length;
			rows = rows.filter((row) => !inDeck(deckKey(row.deck), path));
			return before - rows.length;
		},
		async removeAll() {
			const count = rows.length;
			rows = [];
			return count;
		},
		async saveMemory(id, memory) {
			const row = rows.find((candidate) => candidate.id === id);
			if (row) row.memory = { ...memory, times: [...memory.times] };
		},
		async resetMemory() {
			for (const row of rows) row.memory = null;
		},
		async usage() {
			return {
				count: rows.length,
				bytes: rows.reduce((sum, row) => sum + cardBytes(row.front, row.answers), 0),
			};
		},
	};
}
