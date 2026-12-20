import type { ChallengeResult } from "@/lib/storage/challengeLog";
import { localDay } from "@/lib/storage/learningStore";

/** Averages over typing runs need at least this many runs, as for answers elsewhere in Results. */
export const TYPING_MIN_RUNS = 3;

/** An average `value` and the number `n` of values it was taken from. */
export type Mean = { value: number; n: number };

/** The mean and the count of `values`, or null for an empty list. */
function meanOf(values: readonly number[]): Mean | null {
	if (values.length === 0) return null;
	return { value: values.reduce((a, b) => a + b, 0) / values.length, n: values.length };
}

/** The speeds (characters per minute) of the runs that have one; runs without are left out. */
const speedsOf = (runs: readonly ChallengeResult[]) =>
	runs.flatMap((run) => (run.cpm === null ? [] : [run.cpm]));
/** The accuracies of the runs that have one; runs without are left out. */
const accuraciesOf = (runs: readonly ChallengeResult[]) =>
	runs.flatMap((run) => (run.accuracy === null ? [] : [run.accuracy]));

/**
 * Totals over a set of typing runs, as returned by `typingTotals`; computed for display and not
 * stored.
 */
export type TypingTotals = {
	runs: number;
	/** Runs that reached the end of the passage with no mistake left. */
	completed: number;
	/** Characters typed, over every run. */
	typed: number;
	/** Time spent typing (not idle time), in milliseconds. */
	activeMs: number;
	bestCpm: number | null;
	cpm: Mean | null;
	accuracy: Mean | null;
};

/**
 * Totals over typing runs. Speed and accuracy come only from the runs that have them, so
 * `bestCpm`, `cpm` and `accuracy` are null when none does.
 */
export function typingTotals(runs: readonly ChallengeResult[]): TypingTotals {
	const speeds = speedsOf(runs);
	return {
		runs: runs.length,
		completed: runs.filter((run) => run.completed).length,
		typed: runs.reduce((sum, run) => sum + run.typed, 0),
		activeMs: runs.reduce((sum, run) => sum + run.activeMs, 0),
		bestCpm: speeds.length === 0 ? null : Math.max(...speeds),
		cpm: meanOf(speeds),
		accuracy: meanOf(accuraciesOf(runs)),
	};
}

/** One day of typing runs, from `typingByDay`; `day` is a YYYY-MM-DD string. */
export type TypingDay = {
	day: string;
	runs: number;
	/** Mean speed of the day's runs that have one; null if none does. */
	cpm: number | null;
	accuracy: number | null;
};

/** One entry per day with runs, oldest first. */
export function typingByDay(
	runs: readonly ChallengeResult[],
	dayOf: (at: number) => string = localDay,
): TypingDay[] {
	const days = new Map<string, ChallengeResult[]>();
	for (const run of runs) {
		const day = dayOf(run.at);
		days.set(day, [...(days.get(day) ?? []), run]);
	}
	return [...days.entries()]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([day, group]) => ({
			day,
			runs: group.length,
			cpm: meanOf(speedsOf(group))?.value ?? null,
			accuracy: meanOf(accuraciesOf(group))?.value ?? null,
		}));
}

/** A character missed on the first try: how many times in total and in how many runs. */
export type MissedCharacter = { grapheme: string; count: number; runs: number };

/**
 * The characters missed on the first try, summed over the runs. Each run keeps its own top 20, so
 * a rarely missed character can be absent from a run; the counts are of what was kept.
 */
export function missedCharacters(runs: readonly ChallengeResult[], limit = 10): MissedCharacter[] {
	const totals = new Map<string, MissedCharacter>();
	for (const run of runs) {
		for (const { grapheme, count } of run.errorGraphemes) {
			const row = totals.get(grapheme) ?? { grapheme, count: 0, runs: 0 };
			row.count += count;
			row.runs += 1;
			totals.set(grapheme, row);
		}
	}
	return [...totals.values()]
		.sort((a, b) => b.count - a.count || b.runs - a.runs || (a.grapheme < b.grapheme ? -1 : 1))
		.slice(0, limit);
}

/**
 * One line of the per-text table: the runs of one text, from `byText`. `lastAt` is the time of the
 * latest run, epoch ms; `cpm` is characters per minute.
 */
export type TextRow = {
	/** Null for runs of texts that have since been deleted (all grouped together). */
	textId: string | null;
	title: string | null;
	runs: number;
	completed: number;
	cpm: number | null;
	accuracy: number | null;
	bestCpm: number | null;
	lastAt: number;
};

/** Runs grouped by text, the most recently practised first. */
export function byText(
	runs: readonly ChallengeResult[],
	titles: Readonly<Record<string, string>>,
	limit = 10,
): TextRow[] {
	const groups = new Map<string | null, ChallengeResult[]>();
	for (const run of runs) {
		groups.set(run.textId, [...(groups.get(run.textId) ?? []), run]);
	}
	return [...groups.entries()]
		.map(([textId, group]): TextRow => {
			const speeds = speedsOf(group);
			return {
				textId,
				title: textId === null ? null : (titles[textId] ?? null),
				runs: group.length,
				completed: group.filter((run) => run.completed).length,
				cpm: meanOf(speeds)?.value ?? null,
				accuracy: meanOf(accuraciesOf(group))?.value ?? null,
				bestCpm: speeds.length === 0 ? null : Math.max(...speeds),
				lastAt: Math.max(...group.map((run) => run.at)),
			};
		})
		.sort((a, b) => b.lastAt - a.lastAt)
		.slice(0, limit);
}

/** A round number at or above `value`: 1, 2 or 5 times a power of ten. 0 gives 10. */
export function niceMax(value: number): number {
	if (!(value > 0)) return 10;
	const power = 10 ** Math.floor(Math.log10(value));
	for (const step of [1, 2, 5, 10]) if (value <= step * power) return step * power;
	return 10 * power;
}
