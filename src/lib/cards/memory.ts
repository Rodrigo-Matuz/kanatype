/**
 * What the app remembers about one card, and how an answer changes it.
 *
 * `strength` runs from 0 (not known) to 1 (known well) and moves halfway toward the result of the
 * latest answer, so one lucky or unlucky answer never decides a card. There are no intervals and
 * no due dates: the picker (`picker.ts`) simply favours weak cards.
 */

export type CardMemory = {
	strength: number;
	/** How many times the card has been answered. */
	seen: number;
	/** How long the last few "I remember" answers took, in milliseconds (simple cards). */
	times: number[];
};

/** The memory of a card that has never been answered. */
export const NEW_MEMORY: CardMemory = { strength: 0, seen: 0, times: [] };

/** A result below this brings the card back soon, in the same session. */
export const RETURN_BELOW = 0.6;
/** How much of the old strength is kept when a new result arrives. */
export const KEEP = 0.5;
/** Until a card has `MIN_HISTORY` timed answers, "fast" and "slow" are judged against this. */
export const DEFAULT_BASELINE_MS = 6000;
/**
 * How many timed answers a card needs before its own median time replaces `DEFAULT_BASELINE_MS`.
 */
export const MIN_HISTORY = 3;
/** A pause longer than this (a coffee break) is counted as this long. */
export const MAX_TIME_MS = 120_000;
/** How many timed answers are kept per card. */
export const HISTORY_LENGTH = 10;
/** At or below this share of the card's usual time an answer is as fast as it gets. */
export const FAST_RATIO = 0.75;
/** At or above this share of the usual time it counts as barely remembered. */
export const SLOW_RATIO = 2;
/** The score of a slow "I remember": better than a miss, far from knowing it. */
export const SLOW_SCORE = 0.5;

/**
 * The middle value, or the mean of the two middle ones for an even count. The list is not changed.
 * An empty list gives NaN, so callers check the length first.
 */
function median(values: readonly number[]): number {
	const sorted = [...values].sort((a, b) => a - b);
	const middle = Math.floor(sorted.length / 2);
	return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * How well a timed "I remember" shows the card is known: 1 when quick, down to `SLOW_SCORE` when
 * slow, judged against the card's own usual time once it has one.
 */
export function timeScore(ms: number, history: readonly number[]): number {
	const baseline = history.length >= MIN_HISTORY ? median(history) : DEFAULT_BASELINE_MS;
	const time = Number.isFinite(ms) ? Math.min(Math.max(ms, 0), MAX_TIME_MS) : MAX_TIME_MS;
	const ratio = time / Math.max(baseline, 1);
	if (ratio <= FAST_RATIO) return 1;
	if (ratio >= SLOW_RATIO) return SLOW_SCORE;
	return 1 - ((1 - SLOW_SCORE) * (ratio - FAST_RATIO)) / (SLOW_RATIO - FAST_RATIO);
}

/** The result of a simple card: "I don't remember" is 0, "I remember" depends on the time taken. */
export function simpleResult(remembered: boolean, ms: number, memory: CardMemory): number {
	return remembered ? timeScore(ms, memory.times) : 0;
}

/**
 * The memory after an answer whose result (0 to 1) was `result`. `timeMs` is given for a timed
 * "I remember"; it is kept so the next answer is judged against how long this card usually takes.
 */
export function updateMemory(memory: CardMemory, result: number, timeMs?: number): CardMemory {
	const clamped = Math.min(Math.max(Number.isFinite(result) ? result : 0, 0), 1);
	const strength = memory.seen === 0 ? clamped : KEEP * memory.strength + (1 - KEEP) * clamped;
	const times =
		timeMs !== undefined && Number.isFinite(timeMs)
			? [...memory.times, Math.min(Math.max(timeMs, 0), MAX_TIME_MS)].slice(-HISTORY_LENGTH)
			: memory.times;
	return { strength, seen: memory.seen + 1, times };
}
