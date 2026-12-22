/**
 * Speed tracking (switched on for one app session): how long right answers take, judged against
 * the learner's own average for the same kind of prompt and answer format. A slow prompt is only
 * asked more often; what the model thinks the learner knows does not change.
 */

/** A running average of answer times: how many samples, and their average in milliseconds. */
export type Timed = { count: number; avgMs: number };

/**
 * What kind of question a time belongs to. Each has its own average: one shared average would make
 * nearly every kanji look slow beside a kana.
 */
export const SPEED_KINDS = ["kana", "pair", "meaning", "reading"] as const;
export type SpeedKind = (typeof SPEED_KINDS)[number];

/** The kind of a prompt key; `reading` says a kanji asked for its reading, not its meaning. */
export function speedKindOf(key: string, reading: boolean): SpeedKind {
	if (key.startsWith("pair:")) return "pair";
	if (key.startsWith("kanji-")) return reading ? "reading" : "meaning";
	return "kana";
}

/** Longer than this without an answer and the learner is taken to be away. */
export const AFK_MS = 60_000;
/** No judgement before the average rests on this many answers of the same kind and format. */
export const SPEED_MIN_SAMPLES = 5;
/** Slow means this many times the learner's average, and at least `SLOW_FLOOR_MS` over it. */
export const SLOW_RATIO = 1.5;
export const SLOW_FLOOR_MS = 700;
/** After this many samples the average moves with recent answers instead of settling for good. */
const WINDOW = 20;

/** The average with one more answer time in it. */
export function addTime(timed: Timed | undefined, ms: number): Timed {
	const count = (timed?.count ?? 0) + 1;
	const from = timed?.avgMs ?? ms;
	return { count, avgMs: from + (ms - from) / Math.min(count, WINDOW) };
}

/** Whether an answer that took `ms` is slow for a learner whose average so far is `usual`. */
export function isSlow(ms: number, usual: Timed | undefined): boolean {
	if (!usual || usual.count < SPEED_MIN_SAMPLES) return false;
	return ms > usual.avgMs * SLOW_RATIO && ms - usual.avgMs >= SLOW_FLOOR_MS;
}

/** A stored average checked: undefined unless both numbers are finite and positive. */
export function parseTimed(value: unknown): Timed | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const { count, avgMs } = value as Record<string, unknown>;
	if (typeof count !== "number" || !Number.isFinite(count) || count < 1) return undefined;
	if (typeof avgMs !== "number" || !Number.isFinite(avgMs) || avgMs <= 0) return undefined;
	return { count: Math.floor(count), avgMs };
}
