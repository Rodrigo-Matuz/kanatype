import { toKatakana } from "@/data/pairs";
import type { CharacterTotals, DailyTotals, UsageTotals } from "@/lib/storage/learningStore";

/**
 * Results, worked out from the totals the history database holds. Pure: every number on the
 * Results page comes through here, and the definitions the page shows describe exactly this.
 *
 * Nothing is ranked or compared below its sample size: a figure from too few answers is
 * reported as "thin" with the count so far, never as a percentage.
 */

/** Answers needed before an accuracy or a ranking is shown. */
export const MIN_SAMPLE = 10;
/** Answers a day needs before it gets a point on the accuracy chart. */
export const MIN_DAY_POINT = 5;
/** The most characters in each of the hardest and easiest lists. */
export const LIST_SIZE = 5;
/** A list needs at least this many characters to be worth showing. */
export const MIN_LIST = 2;
/** How many weeks the Overview calendar shows by default. */
export const CALENDAR_WEEKS = 26;
/** Answers in a day for each calendar shade after "none": 1+, 10+, 30+, 80+. */
export const CALENDAR_STEPS = [1, 10, 30, 80] as const;

/**
 * The time range the Results page looks at: the last 7, 30 or 90 days including today, or "all"
 * for no limit.
 */
export type Window = 7 | 30 | 90 | "all";
/** The windows the page offers, in the order shown. */
export const WINDOWS: readonly Window[] = [7, 30, 90, "all"];

/** Usage totals with every count at 0. */
export const emptyTotals = (): UsageTotals => ({
	answered: 0,
	firstTryCorrect: 0,
	skipped: 0,
	hinted: 0,
	activeMs: 0,
	responseMsSum: 0,
	responseCount: 0,
});

/** The field-by-field sum of `rows` as a new object; all zeros for an empty list. */
export function sumTotals(rows: readonly UsageTotals[]): UsageTotals {
	const total = emptyTotals();
	for (const row of rows) {
		total.answered += row.answered;
		total.firstTryCorrect += row.firstTryCorrect;
		total.skipped += row.skipped;
		total.hinted += row.hinted;
		total.activeMs += row.activeMs;
		total.responseMsSum += row.responseMsSum;
		total.responseCount += row.responseCount;
	}
	return total;
}

/** The 95% Wilson score interval for `successes` out of `n`, or null with no trials. */
export function wilson(
	successes: number,
	n: number,
	z = 1.96,
): { low: number; high: number } | null {
	if (n <= 0) return null;
	const p = Math.min(1, Math.max(0, successes / n));
	const z2 = z * z;
	const denominator = 1 + z2 / n;
	const centre = (p + z2 / (2 * n)) / denominator;
	const margin = (z * Math.sqrt((p * (1 - p) + z2 / (4 * n)) / n)) / denominator;
	return { low: Math.max(0, centre - margin), high: Math.min(1, centre + margin) };
}

/**
 * First-try accuracy: "thin" with the answer count so far and `needed` when there are too few
 * answers, otherwise `value` (0 to 1) with the 95% Wilson interval `low` to `high`.
 */
export type Accuracy =
	| { state: "thin"; n: number; needed: number }
	| { state: "ok"; n: number; value: number; low: number; high: number };

/** Accuracy = answers right at the first try / answers; thin below `MIN_SAMPLE`. */
export function accuracyOf(totals: Pick<UsageTotals, "answered" | "firstTryCorrect">): Accuracy {
	const interval = wilson(totals.firstTryCorrect, totals.answered);
	if (totals.answered < MIN_SAMPLE || !interval)
		return { state: "thin", n: totals.answered, needed: MIN_SAMPLE };
	return {
		state: "ok",
		n: totals.answered,
		value: totals.firstTryCorrect / totals.answered,
		...interval,
	};
}

/**
 * Recognition time: "thin" with the timed-answer count so far and `needed` when there are too few,
 * otherwise the mean `ms` in milliseconds.
 */
export type Speed =
	| { state: "thin"; n: number; needed: number }
	| { state: "ok"; n: number; ms: number };

/** Recognition time: the average over the answers that were timed; thin below `MIN_SAMPLE`. */
export function speedOf(totals: Pick<UsageTotals, "responseMsSum" | "responseCount">): Speed {
	if (totals.responseCount < MIN_SAMPLE)
		return { state: "thin", n: totals.responseCount, needed: MIN_SAMPLE };
	return {
		state: "ok",
		n: totals.responseCount,
		ms: totals.responseMsSum / totals.responseCount,
	};
}

// --- Days -------------------------------------------------------------------------------------

const DAY_MS = 86_400_000;

/** Whole days since 1970 for a YYYY-MM-DD day; calendar arithmetic with no time zone or DST. */
function dayNumber(day: string): number {
	const [year, month, date] = day.split("-").map(Number);
	return Math.round(Date.UTC(year, month - 1, date) / DAY_MS);
}

/** Days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from: string, to: string): number => dayNumber(to) - dayNumber(from);

/**
 * The YYYY-MM-DD day `days` calendar days after `day` (before it when negative). No time zone or
 * DST is involved.
 */
export function addDays(day: string, days: number): string {
	const date = new Date((dayNumber(day) + days) * DAY_MS);
	const pad = (value: number) => String(value).padStart(2, "0");
	return `${date.getUTCFullYear()}-${pad(date.getUTCMonth() + 1)}-${pad(date.getUTCDate())}`;
}

/** 0 = Monday ... 6 = Sunday. */
export function weekdayIndex(day: string): number {
	return (((dayNumber(day) + 3) % 7) + 7) % 7;
}

/** The first day of a window ending today, or null for all time. */
export function windowStart(window: Window, today: string): string | null {
	return window === "all" ? null : addDays(today, -(window - 1));
}

/** Local midnight at the start of a YYYY-MM-DD day, in epoch milliseconds. */
export function startOfDay(day: string): number {
	const [year, month, date] = day.split("-").map(Number);
	return new Date(year, month - 1, date).getTime();
}

/** The period just before the window, of the same length; null for all time. */
export function previousRange(window: Window, today: string): { from: string; to: string } | null {
	if (window === "all") return null;
	const start = addDays(today, -(window - 1));
	return { from: addDays(start, -window), to: addDays(start, -1) };
}

/**
 * Whether `day` is inside the window ending `today`: days after today are outside, and "all" has
 * no start.
 */
export function inWindow(day: string, window: Window, today: string): boolean {
	const start = windowStart(window, today);
	return day <= today && (start === null || day >= start);
}

/** Every day with at least one answer, in order, and each day's totals. */
export function perDay(rows: readonly DailyTotals[]): Map<string, UsageTotals> {
	const groups = new Map<string, DailyTotals[]>();
	for (const row of rows) {
		const list = groups.get(row.day);
		if (list) list.push(row);
		else groups.set(row.day, [row]);
	}
	return new Map(
		[...groups.entries()]
			.sort(([a], [b]) => (a < b ? -1 : 1))
			.map(([day, list]) => [day, sumTotals(list)]),
	);
}

/**
 * Streaks count days in a row with at least one answer. The current streak is still alive when
 * the last practice day was yesterday, so it does not read 0 every morning before practising.
 */
export function streaks(
	days: readonly string[],
	today: string,
): { current: number; longest: number } {
	const sorted = [...new Set(days)].filter((day) => day <= today).sort();
	let longest = 0;
	let run = 0;
	let previous: string | null = null;
	for (const day of sorted) {
		run = previous !== null && addDays(previous, 1) === day ? run + 1 : 1;
		longest = Math.max(longest, run);
		previous = day;
	}
	const last = sorted[sorted.length - 1];
	const alive = last !== undefined && (last === today || last === addDays(today, -1));
	return { current: alive ? run : 0, longest };
}

/**
 * What was done on one day, counted as `answers` (kana and kanji), typing `runs` and card
 * `reviews`.
 */
export type Activity = { answers: number; runs: number; reviews: number };

/**
 * Everything done in a day: kana and kanji answers, typing runs and card reviews added together.
 */
export const activityTotal = (activity: Activity): number =>
	activity.answers + activity.runs + activity.reviews;

/**
 * What was done on each day: kana and kanji answers, typing runs and card reviews. Each counts
 * once. `dayOf` turns a time into the local day, the way the database's days are made.
 */
export function activityByDay(
	kana: ReadonlyMap<string, { answered: number }>,
	runTimes: readonly number[],
	reviewTimes: readonly number[],
	dayOf: (at: number) => string,
): Map<string, Activity> {
	const days = new Map<string, Activity>();
	const entry = (day: string) => {
		let found = days.get(day);
		if (!found) {
			found = { answers: 0, runs: 0, reviews: 0 };
			days.set(day, found);
		}
		return found;
	};
	for (const [day, totals] of kana)
		if (totals.answered > 0) entry(day).answers += totals.answered;
	for (const at of runTimes) entry(dayOf(at)).runs += 1;
	for (const at of reviewTimes) entry(dayOf(at)).reviews += 1;
	return days;
}

/** One day on the accuracy chart, from `trend`. */
export type TrendPoint = {
	day: string;
	answered: number;
	firstTryCorrect: number;
	/** First-try accuracy, or null when the day has fewer than `MIN_DAY_POINT` answers. */
	accuracy: number | null;
};

/** Days with answers inside the window, oldest first. Days without enough answers carry null. */
export function trend(
	days: ReadonlyMap<string, UsageTotals>,
	window: Window,
	today: string,
): { start: string; end: string; points: TrendPoint[] } {
	const points: TrendPoint[] = [];
	for (const [day, totals] of days) {
		if (!inWindow(day, window, today) || totals.answered === 0) continue;
		points.push({
			day,
			answered: totals.answered,
			firstTryCorrect: totals.firstTryCorrect,
			accuracy:
				totals.answered >= MIN_DAY_POINT ? totals.firstTryCorrect / totals.answered : null,
		});
	}
	const start = windowStart(window, today) ?? points[0]?.day ?? today;
	return { start, end: today, points };
}

/** One day on the answer-time chart, from `speedTrend`. */
export type SpeedPoint = {
	day: string;
	/** Answers that were timed on this day. */
	timed: number;
	/** Average time to the first answer in milliseconds, or null below `MIN_DAY_POINT` timed answers. */
	ms: number | null;
};

/** Average answer time per day with timed answers inside the window, oldest first. */
export function speedTrend(
	days: ReadonlyMap<string, UsageTotals>,
	window: Window,
	today: string,
): { start: string; end: string; points: SpeedPoint[] } {
	const points: SpeedPoint[] = [];
	for (const [day, totals] of days) {
		if (!inWindow(day, window, today) || totals.responseCount === 0) continue;
		points.push({
			day,
			timed: totals.responseCount,
			ms:
				totals.responseCount >= MIN_DAY_POINT
					? totals.responseMsSum / totals.responseCount
					: null,
		});
	}
	const start = windowStart(window, today) ?? points[0]?.day ?? today;
	return { start, end: today, points };
}

/** The answers given on one weekday inside the window, from `byWeekday`. */
export type WeekdayRow = {
	/** 0 = Monday ... 6 = Sunday. */
	weekday: number;
	answered: number;
	/** Different days of this weekday with at least one answer. */
	days: number;
};

/** Answers added up by weekday inside the window, Monday first; always seven rows. */
export function byWeekday(
	rows: readonly DailyTotals[],
	window: Window,
	today: string,
): WeekdayRow[] {
	const result: WeekdayRow[] = Array.from({ length: 7 }, (_, weekday) => ({
		weekday,
		answered: 0,
		days: 0,
	}));
	const perDay = new Map<string, number>();
	for (const row of rows) {
		if (!inWindow(row.day, window, today)) continue;
		perDay.set(row.day, (perDay.get(row.day) ?? 0) + row.answered);
	}
	for (const [day, answered] of perDay) {
		if (answered === 0) continue;
		const entry = result[weekdayIndex(day)];
		entry.answered += answered;
		entry.days += 1;
	}
	return result;
}

/**
 * The totals and accuracy for one script (`shownAs`) or one answer mode (`format`); `key` is that
 * value.
 */
export type Group = { key: string; totals: UsageTotals; accuracy: Accuracy };

/** Totals per script or per answer mode, most answers first; groups with no answers are left out. */
export function groupBy(
	rows: readonly DailyTotals[],
	field: "shownAs" | "format",
	window: Window,
	today: string,
): Group[] {
	const groups = new Map<string, DailyTotals[]>();
	for (const row of rows) {
		if (!inWindow(row.day, window, today)) continue;
		const list = groups.get(row[field]);
		if (list) list.push(row);
		else groups.set(row[field], [row]);
	}
	return [...groups.entries()]
		.map(([key, list]) => {
			const totals = sumTotals(list);
			return { key, totals, accuracy: accuracyOf(totals) };
		})
		.filter((group) => group.totals.answered > 0)
		.sort((a, b) => b.totals.answered - a.totals.answered || (a.key < b.key ? -1 : 1));
}

/** One day on the calendar: its answer count and the shade to draw, from `calendarLevel`. */
export type CalendarCell = { day: string; answered: number; level: 0 | 1 | 2 | 3 | 4 };

/**
 * The calendar shade, 0 (no answers) to 4, for a day with `answered` answers, using
 * `CALENDAR_STEPS`.
 */
export const calendarLevel = (answered: number): CalendarCell["level"] =>
	CALENDAR_STEPS.filter((step) => answered >= step).length as CalendarCell["level"];

/**
 * Practice by day for the last `weeks` weeks, as columns of Monday to Sunday. The last column
 * ends with today; days after today are null. Not tied to the time window: it is the overview.
 */
export function calendar(
	days: ReadonlyMap<string, { answered: number }>,
	today: string,
	weeks = CALENDAR_WEEKS,
): (CalendarCell | null)[][] {
	const thisMonday = addDays(today, -weekdayIndex(today));
	const first = addDays(thisMonday, -7 * (weeks - 1));
	const columns: (CalendarCell | null)[][] = [];
	for (let week = 0; week < weeks; week += 1) {
		const column: (CalendarCell | null)[] = [];
		for (let weekday = 0; weekday < 7; weekday += 1) {
			const day = addDays(first, week * 7 + weekday);
			const answered = day > today ? 0 : (days.get(day)?.answered ?? 0);
			column.push(day > today ? null : { day, answered, level: calendarLevel(answered) });
		}
		columns.push(column);
	}
	return columns;
}

// --- Characters -------------------------------------------------------------------------------

/**
 * One character's totals and accuracy in the window; `promptKey` is the prompt key the attempt log
 * uses for it.
 */
export type CharacterStat = {
	promptKey: string;
	totals: UsageTotals;
	accuracy: Accuracy;
	/** True with at least `MIN_SAMPLE` answers: only these are ranked. */
	ranked: boolean;
};

/**
 * The characters of the window sorted for the Results page, from `rankCharacters`; computed on
 * demand and not stored.
 */
export type CharacterReport = {
	/** Everything seen in the window: ranked characters hardest first, then the thin ones. */
	all: CharacterStat[];
	hardest: CharacterStat[];
	easiest: CharacterStat[];
	rankedCount: number;
};

/**
 * Hardest = the lowest upper bound of the 95% interval (so a character is "hard" only when even
 * its optimistic estimate is low); easiest = the highest lower bound. A character with few
 * answers can therefore be neither. The two lists never share a character: each holds at most
 * half of the ranked ones.
 */
export function rankCharacters(rows: readonly CharacterTotals[]): CharacterReport {
	const stats: CharacterStat[] = rows
		.filter((row) => row.answered > 0)
		.map((row) => ({
			promptKey: row.promptKey,
			totals: row,
			accuracy: accuracyOf(row),
			ranked: row.answered >= MIN_SAMPLE,
		}));
	const bounds = (stat: CharacterStat) =>
		stat.accuracy.state === "ok" ? stat.accuracy : { low: 0, high: 1 };
	const byKey = (a: CharacterStat, b: CharacterStat) => (a.promptKey < b.promptKey ? -1 : 1);
	const ranked = stats.filter((stat) => stat.ranked);
	const hardFirst = [...ranked].sort(
		(a, b) => bounds(a).high - bounds(b).high || bounds(a).low - bounds(b).low || byKey(a, b),
	);
	const easyFirst = [...ranked].sort(
		(a, b) => bounds(b).low - bounds(a).low || bounds(b).high - bounds(a).high || byKey(a, b),
	);
	const thin = stats
		.filter((stat) => !stat.ranked)
		.sort((a, b) => b.totals.answered - a.totals.answered || byKey(a, b));
	const size = Math.min(LIST_SIZE, Math.floor(ranked.length / 2));
	return {
		all: [...hardFirst, ...thin],
		hardest: size >= MIN_LIST ? hardFirst.slice(0, size) : [],
		easiest: size >= MIN_LIST ? easyFirst.slice(0, size) : [],
		rankedCount: ranked.length,
	};
}

/** What to show for a prompt key: one glyph, or the hiragana and katakana of a pair. */
export function glyphsOf(promptKey: string): string[] {
	const at = promptKey.indexOf(":");
	const kind = promptKey.slice(0, at);
	const glyph = promptKey.slice(at + 1);
	return kind === "pair" ? [glyph, toKatakana(glyph)] : [glyph];
}
