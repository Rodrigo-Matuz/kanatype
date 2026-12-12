import { expect, test } from "bun:test";
import type { CharacterTotals, DailyTotals, UsageTotals } from "@/lib/storage/learningStore";
import {
	accuracyOf,
	addDays,
	byWeekday,
	calendar,
	calendarLevel,
	emptyTotals,
	glyphsOf,
	groupBy,
	inWindow,
	MIN_DAY_POINT,
	MIN_SAMPLE,
	perDay,
	rankCharacters,
	speedOf,
	speedTrend,
	streaks,
	sumTotals,
	trend,
	weekdayIndex,
	wilson,
	windowStart,
} from "./stats";

const totals = (over: Partial<UsageTotals> = {}): UsageTotals => ({ ...emptyTotals(), ...over });
const day = (date: string, over: Partial<DailyTotals> = {}): DailyTotals => ({
	day: date,
	shownAs: "hiragana",
	format: "type",
	...totals({ answered: 10, firstTryCorrect: 8 }),
	...over,
});
const character = (key: string, answered: number, firstTryCorrect: number): CharacterTotals => ({
	promptKey: key,
	...totals({ answered, firstTryCorrect }),
});

test("Wilson interval matches hand-computed values", () => {
	// 8 of 10: centre (0.8 + 1.9208) / 1.38416 = 0.7167, margin 1.96 * sqrt(0.0256) / 1.38416 = 0.2266.
	const eight = wilson(8, 10);
	expect(eight?.low).toBeCloseTo(0.4901, 3);
	expect(eight?.high).toBeCloseTo(0.9433, 3);
	// 0 of 10 and 10 of 10 are mirror images, and stay inside 0..1.
	const none = wilson(0, 10);
	expect(none?.low).toBe(0);
	expect(none?.high).toBeCloseTo(0.2775, 3);
	const all = wilson(10, 10);
	expect(all?.high).toBe(1);
	expect(all?.low).toBeCloseTo(0.7225, 3);
	expect(wilson(0, 0)).toBeNull();
});

test("the interval narrows as the sample grows at the same rate", () => {
	const small = wilson(8, 10);
	const large = wilson(80, 100);
	if (!small || !large) throw new Error("no interval");
	expect(large.high - large.low).toBeLessThan(small.high - small.low);
});

test("accuracy is thin below the sample size and never a percentage then", () => {
	expect(accuracyOf({ answered: MIN_SAMPLE - 1, firstTryCorrect: 9 })).toEqual({
		state: "thin",
		n: 9,
		needed: 10,
	});
	const ok = accuracyOf({ answered: 20, firstTryCorrect: 15 });
	expect(ok.state).toBe("ok");
	if (ok.state === "ok") {
		expect(ok.value).toBe(0.75);
		expect(ok.low).toBeLessThan(0.75);
		expect(ok.high).toBeGreaterThan(0.75);
	}
	expect(accuracyOf({ answered: 0, firstTryCorrect: 0 }).state).toBe("thin");
});

test("recognition time averages the timed answers, and is thin under 10 of them", () => {
	expect(speedOf({ responseMsSum: 9000, responseCount: 9 })).toEqual({
		state: "thin",
		n: 9,
		needed: 10,
	});
	expect(speedOf({ responseMsSum: 25_000, responseCount: 10 })).toEqual({
		state: "ok",
		n: 10,
		ms: 2500,
	});
});

test("totals add up field by field", () => {
	const sum = sumTotals([
		totals({
			answered: 3,
			firstTryCorrect: 2,
			skipped: 1,
			hinted: 0,
			activeMs: 100,
			responseMsSum: 50,
			responseCount: 2,
		}),
		totals({
			answered: 4,
			firstTryCorrect: 1,
			skipped: 0,
			hinted: 2,
			activeMs: 200,
			responseMsSum: 70,
			responseCount: 3,
		}),
	]);
	expect(sum).toEqual({
		answered: 7,
		firstTryCorrect: 3,
		skipped: 1,
		hinted: 2,
		activeMs: 300,
		responseMsSum: 120,
		responseCount: 5,
	});
});

test("day arithmetic crosses months and years, and weekdays count from Monday", () => {
	expect(addDays("2026-02-28", 1)).toBe("2026-03-01");
	expect(addDays("2026-01-01", -1)).toBe("2025-12-31");
	expect(addDays("2028-02-28", 1)).toBe("2028-02-29");
	expect(weekdayIndex("2026-06-10")).toBe(2); // a Wednesday
	expect(weekdayIndex("2026-06-08")).toBe(0);
	expect(weekdayIndex("2026-06-14")).toBe(6);
	expect(weekdayIndex("1970-01-01")).toBe(3); // a Thursday
});

test("a window of N days is today and the N-1 before it", () => {
	expect(windowStart(7, "2026-06-10")).toBe("2026-06-04");
	expect(windowStart("all", "2026-06-10")).toBeNull();
	expect(inWindow("2026-06-04", 7, "2026-06-10")).toBe(true);
	expect(inWindow("2026-06-03", 7, "2026-06-10")).toBe(false);
	expect(inWindow("2026-06-11", "all", "2026-06-10")).toBe(false); // the future is never counted
	expect(inWindow("2020-01-01", "all", "2026-06-10")).toBe(true);
});

test("streaks count consecutive days, and stay alive until a day is missed", () => {
	const days = ["2026-06-01", "2026-06-02", "2026-06-03", "2026-06-05", "2026-06-06"];
	expect(streaks(days, "2026-06-06")).toEqual({ current: 2, longest: 3 });
	// Not practised yet today: yesterday's run still counts.
	expect(streaks(days, "2026-06-07")).toEqual({ current: 2, longest: 3 });
	// A whole day missed: the current streak is over, the longest remains.
	expect(streaks(days, "2026-06-08")).toEqual({ current: 0, longest: 3 });
	expect(streaks([], "2026-06-08")).toEqual({ current: 0, longest: 0 });
	// Duplicates and the future are ignored; a month boundary is consecutive.
	expect(streaks(["2026-02-28", "2026-02-28", "2026-03-01", "2026-03-09"], "2026-03-01")).toEqual(
		{
			current: 2,
			longest: 2,
		},
	);
});

test("days are summed across scripts and modes", () => {
	const map = perDay([
		day("2026-06-02", { answered: 4, firstTryCorrect: 3 }),
		day("2026-06-01", { answered: 10, firstTryCorrect: 5 }),
		day("2026-06-02", { shownAs: "kanji", answered: 6, firstTryCorrect: 1 }),
	]);
	expect([...map.keys()]).toEqual(["2026-06-01", "2026-06-02"]);
	expect(map.get("2026-06-02")?.answered).toBe(10);
	expect(map.get("2026-06-02")?.firstTryCorrect).toBe(4);
});

test("the trend gives a point only to days with enough answers, and lists every day", () => {
	const map = perDay([
		day("2026-06-01", { answered: MIN_DAY_POINT, firstTryCorrect: 4 }),
		day("2026-06-02", { answered: MIN_DAY_POINT - 1, firstTryCorrect: 4 }),
		day("2026-05-01", { answered: 20, firstTryCorrect: 20 }),
	]);
	const week = trend(map, 7, "2026-06-03");
	expect(week.start).toBe("2026-05-28");
	expect(week.points.map((p) => [p.day, p.accuracy])).toEqual([
		["2026-06-01", 0.8],
		["2026-06-02", null],
	]);
	const all = trend(map, "all", "2026-06-03");
	expect(all.start).toBe("2026-05-01");
	expect(all.points).toHaveLength(3);
});

test("groups follow the window, are ordered by answers, and thin groups carry no percentage", () => {
	const rows = [
		day("2026-06-09", { shownAs: "hiragana", answered: 30, firstTryCorrect: 24 }),
		day("2026-06-10", { shownAs: "hiragana", answered: 10, firstTryCorrect: 6 }),
		day("2026-06-10", { shownAs: "kanji", answered: 4, firstTryCorrect: 4 }),
		day("2026-05-01", { shownAs: "katakana", answered: 99, firstTryCorrect: 99 }),
	];
	const groups = groupBy(rows, "shownAs", 7, "2026-06-10");
	expect(groups.map((g) => g.key)).toEqual(["hiragana", "kanji"]);
	expect(groups[0].totals.answered).toBe(40);
	expect(groups[0].accuracy.state).toBe("ok");
	expect(groups[1].accuracy).toEqual({ state: "thin", n: 4, needed: 10 });
	expect(groupBy(rows, "shownAs", "all", "2026-06-10").map((g) => g.key)).toEqual([
		"katakana",
		"hiragana",
		"kanji",
	]);
	expect(groupBy(rows, "format", "all", "2026-06-10")).toHaveLength(1);
});

test("calendar shades follow fixed answer counts", () => {
	expect([0, 1, 9, 10, 29, 30, 79, 80, 500].map(calendarLevel)).toEqual([
		0, 1, 1, 2, 2, 3, 3, 4, 4,
	]);
});

test("the calendar runs Monday to Sunday, ends with today, and leaves the future empty", () => {
	// 2026-06-10 is a Wednesday.
	const map = perDay([
		day("2026-06-08", { answered: 1, firstTryCorrect: 1 }),
		day("2026-06-10", { answered: 12, firstTryCorrect: 9 }),
		day("2026-06-02", { answered: 80, firstTryCorrect: 70 }),
	]);
	const weeks = calendar(map, "2026-06-10", 2);
	expect(weeks).toHaveLength(2);
	expect(weeks[0][0]?.day).toBe("2026-06-01");
	expect(weeks[0][1]).toEqual({ day: "2026-06-02", answered: 80, level: 4 });
	expect(weeks[1][0]).toEqual({ day: "2026-06-08", answered: 1, level: 1 });
	expect(weeks[1][1]).toEqual({ day: "2026-06-09", answered: 0, level: 0 });
	expect(weeks[1][2]).toEqual({ day: "2026-06-10", answered: 12, level: 2 });
	expect(weeks[1].slice(3)).toEqual([null, null, null, null]);
});

test("characters are ranked only with enough answers, hardest by the upper bound", () => {
	// Ten characters with 10 answers each and 0..9 right, plus two that are too thin to rank.
	const rows = [
		...Array.from({ length: 10 }, (_, right) =>
			character(`hiragana:${String.fromCharCode(0x3042 + right * 2)}`, 10, right),
		),
		character("hiragana:ん", 9, 0), // terrible, but only 9 answers
		character("kanji-meaning:日", 3, 3),
	];
	const report = rankCharacters(rows);
	expect(report.rankedCount).toBe(10);
	expect(report.all).toHaveLength(12);
	// Hardest first: 0 right, then 1, ...
	expect(report.all.slice(0, 10).map((c) => c.totals.firstTryCorrect)).toEqual([
		0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
	]);
	// Then the thin ones, most answers first, never in the lists.
	expect(report.all.slice(10).map((c) => c.promptKey)).toEqual([
		"hiragana:ん",
		"kanji-meaning:日",
	]);
	expect(report.all.slice(10).every((c) => !c.ranked)).toBe(true);
	expect(report.hardest.map((c) => c.totals.firstTryCorrect)).toEqual([0, 1, 2, 3, 4]);
	expect(report.easiest.map((c) => c.totals.firstTryCorrect)).toEqual([9, 8, 7, 6, 5]);
	const shared = report.hardest.filter((c) => report.easiest.includes(c));
	expect(shared).toEqual([]);
});

test("a more certain character outranks a luckier small sample", () => {
	// 9 of 10 and 90 of 100 are both 90%, but the larger sample has the higher lower bound.
	const report = rankCharacters([
		character("hiragana:あ", 10, 9),
		character("hiragana:い", 100, 90),
		character("hiragana:う", 10, 1),
		character("hiragana:え", 10, 2),
	]);
	expect(report.easiest.map((c) => c.promptKey)).toEqual(["hiragana:い", "hiragana:あ"]);
	expect(report.hardest.map((c) => c.promptKey)).toEqual(["hiragana:う", "hiragana:え"]);
});

test("the hardest and easiest lists stay empty with too few ranked characters", () => {
	const three = rankCharacters([
		character("hiragana:あ", 10, 1),
		character("hiragana:い", 10, 5),
		character("hiragana:う", 10, 9),
	]);
	expect(three.rankedCount).toBe(3);
	expect(three.hardest).toEqual([]);
	expect(three.easiest).toEqual([]);
	expect(three.all).toHaveLength(3);
	expect(rankCharacters([character("hiragana:あ", 0, 0)]).all).toEqual([]);
});

test("a prompt key gives the glyphs to draw", () => {
	expect(glyphsOf("hiragana:あ")).toEqual(["あ"]);
	expect(glyphsOf("katakana:ア")).toEqual(["ア"]);
	expect(glyphsOf("kanji-meaning:日")).toEqual(["日"]);
	expect(glyphsOf("pair:あ")).toEqual(["あ", "ア"]);
});

test("answer speed per day needs enough timed answers, and untimed days are left out", () => {
	const days = perDay([
		day("2026-06-10", totals({ answered: 20, responseMsSum: 40_000, responseCount: 20 })),
		day("2026-06-11", totals({ answered: 20, responseMsSum: 9000, responseCount: 3 })),
		day("2026-06-12", totals({ answered: 20, responseMsSum: 0, responseCount: 0 })),
		day("2026-05-01", totals({ answered: 20, responseMsSum: 20_000, responseCount: 10 })),
	]);
	const { start, end, points } = speedTrend(days, 7, "2026-06-13");
	expect(start).toBe("2026-06-07");
	expect(end).toBe("2026-06-13");
	expect(points).toEqual([
		{ day: "2026-06-10", timed: 20, ms: 2000 },
		{ day: "2026-06-11", timed: 3, ms: null },
	]);
	expect(speedTrend(days, "all", "2026-06-13").points).toHaveLength(3);
	expect(speedTrend(new Map(), 30, "2026-06-13").points).toEqual([]);
});

test("weekdays add up answers and count the different days, Monday first", () => {
	// 2026-06-08 is a Monday.
	const rows = [
		day("2026-06-08", { shownAs: "hiragana", ...totals({ answered: 10 }) }),
		day("2026-06-08", { shownAs: "katakana", ...totals({ answered: 5 }) }),
		day("2026-06-15", totals({ answered: 20 })),
		day("2026-06-14", totals({ answered: 7 })),
		day("2026-06-09", totals({ answered: 0 })),
		day("2026-01-05", totals({ answered: 99 })),
	];
	const week = byWeekday(rows, 30, "2026-06-20");
	expect(week.map((row) => row.weekday)).toEqual([0, 1, 2, 3, 4, 5, 6]);
	expect(week[0]).toEqual({ weekday: 0, answered: 35, days: 2 });
	expect(week[1]).toEqual({ weekday: 1, answered: 0, days: 0 });
	expect(week[6]).toEqual({ weekday: 6, answered: 7, days: 1 });
	expect(byWeekday(rows, "all", "2026-06-20")[0].answered).toBe(134);
	expect(
		byWeekday([], 7, "2026-06-20").every((row) => row.answered === 0 && row.days === 0),
	).toBe(true);
});
