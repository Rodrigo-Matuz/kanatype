import { type CardMemory, RETURN_BELOW } from "./memory";

/**
 * Which card comes next. A seeded weighted draw that favours weak cards, so the same seed gives
 * the same session. A card answered badly returns a few cards later in the same session; nothing
 * is scheduled for another day.
 */

export type PickerCard = { id: string; memory: CardMemory };

/**
 * What the picker remembers within one review session; it lives only in memory and is dropped when
 * the session ends.
 */
export type CardSession = {
	/** The cards shown last, oldest first. */
	shown: string[];
	/** Cards answered badly, with how many more answers before each may return. */
	retry: { id: string; wait: number }[];
};

/** The session before any card has been shown. */
export const EMPTY_SESSION: CardSession = { shown: [], retry: [] };

/** A session is this many cards. */
export const SESSION_SIZE = 20;
/** A card answered badly returns after this many other answers. */
export const RETRY_AFTER = 3;
/** The last cards shown are not drawn again at once, unless there is nothing else. */
export const RECENT = 2;
/** A card never seen is as likely as one of this strength (0.2 = fairly weak). */
export const UNSEEN_STRENGTH = 0.2;
/** Even a well-known card keeps a little chance, so nothing is forgotten forever. */
export const MIN_WEIGHT = 0.05;

/**
 * How likely a card is to be drawn: higher the weaker it is, and never 0 because `MIN_WEIGHT` is
 * always added. A card never seen counts as `UNSEEN_STRENGTH`. The weights are not normalised.
 */
export function weightOf(memory: CardMemory): number {
	const strength = memory.seen === 0 ? UNSEEN_STRENGTH : memory.strength;
	return (1 - strength) ** 2 + MIN_WEIGHT;
}

/** The next card's id, or null when there are no cards. */
export function pickNext(
	cards: readonly PickerCard[],
	session: CardSession,
	random: () => number,
): string | null {
	if (cards.length === 0) return null;
	const known = new Set(cards.map((card) => card.id));

	// A card that was answered badly and has waited long enough comes first.
	const due = session.retry
		.filter((entry) => entry.wait <= 0 && known.has(entry.id))
		.sort((a, b) => a.wait - b.wait)[0];
	if (due) return due.id;

	const waiting = new Set(session.retry.map((entry) => entry.id));
	const recent = new Set(session.shown.slice(-RECENT));
	let pool = cards.filter((card) => !waiting.has(card.id) && !recent.has(card.id));
	if (pool.length === 0) pool = cards.filter((card) => !waiting.has(card.id));
	if (pool.length === 0) pool = [...cards];

	const total = pool.reduce((sum, card) => sum + weightOf(card.memory), 0);
	let target = random() * total;
	for (const card of pool) {
		target -= weightOf(card.memory);
		if (target < 0) return card.id;
	}
	return pool[pool.length - 1].id;
}

/** The session after card `id` was answered with `result` (0 to 1). */
export function afterAnswer(session: CardSession, id: string, result: number): CardSession {
	const retry = session.retry
		.filter((entry) => entry.id !== id)
		.map((entry) => ({ id: entry.id, wait: entry.wait - 1 }));
	if (result < RETURN_BELOW) retry.push({ id, wait: RETRY_AFTER });
	return { shown: [...session.shown, id].slice(-RECENT), retry };
}
