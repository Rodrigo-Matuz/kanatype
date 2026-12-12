import { expect, test } from "bun:test";
import type { ChallengeResult } from "@/lib/storage/challengeLog";
import { byText, missedCharacters, niceMax, typingByDay, typingTotals } from "./typing";

let n = 0;
const run = (over: Partial<ChallengeResult> = {}): ChallengeResult => ({
	id: `r${++n}`,
	textId: "t1",
	at: new Date(2026, 5, 10, 12).getTime(),
	characters: 100,
	typed: 100,
	correct: 95,
	incorrect: 0,
	corrected: 5,
	deleted: 5,
	activeMs: 60_000,
	idleMs: 0,
	cpm: 100,
	wpm5: null,
	accuracy: 0.95,
	completed: true,
	errorGraphemes: [],
	...over,
});
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
const DAY = 86_400_000;
const T = Date.UTC(2026, 5, 10, 12);

test("totals add up what happened and average only the runs that have a number", () => {
	const totals = typingTotals([
		run({ cpm: 100, accuracy: 1 }),
		run({ cpm: 200, accuracy: 0.5, completed: false, typed: 50, activeMs: 30_000 }),
		run({ cpm: null, accuracy: null, typed: 10, activeMs: 1000 }),
	]);
	expect(totals).toMatchObject({
		runs: 3,
		completed: 2,
		typed: 160,
		activeMs: 91_000,
		bestCpm: 200,
	});
	expect(totals.cpm).toEqual({ value: 150, n: 2 });
	expect(totals.accuracy).toEqual({ value: 0.75, n: 2 });
});

test("no runs gives zeros and no averages, never NaN", () => {
	const totals = typingTotals([]);
	expect(totals).toEqual({
		runs: 0,
		completed: 0,
		typed: 0,
		activeMs: 0,
		bestCpm: null,
		cpm: null,
		accuracy: null,
	});
});

test("runs are grouped by day, oldest first, with the mean of each day", () => {
	const days = typingByDay(
		[
			run({ at: T + DAY, cpm: 120, accuracy: 0.9 }),
			run({ at: T, cpm: 100, accuracy: 1 }),
			run({ at: T, cpm: 140, accuracy: 0.8 }),
			run({ at: T + 2 * DAY, cpm: null, accuracy: null }),
		],
		dayOf,
	);
	expect(days.map((d) => d.day)).toEqual(["2026-06-10", "2026-06-11", "2026-06-12"]);
	expect(days[0]).toMatchObject({ runs: 2, cpm: 120 });
	expect(days[0].accuracy).toBeCloseTo(0.9);
	expect(days[2]).toMatchObject({ runs: 1, cpm: null, accuracy: null });
});

test("missed characters are summed across runs and ranked, ties by runs then character", () => {
	const missed = missedCharacters([
		run({
			errorGraphemes: [
				{ grapheme: "け", count: 3 },
				{ grapheme: "さ", count: 1 },
			],
		}),
		run({
			errorGraphemes: [
				{ grapheme: "け", count: 2 },
				{ grapheme: "た", count: 5 },
			],
		}),
		run({ errorGraphemes: [{ grapheme: "さ", count: 4 }] }),
	]);
	expect(missed).toEqual([
		{ grapheme: "け", count: 5, runs: 2 },
		{ grapheme: "さ", count: 5, runs: 2 },
		{ grapheme: "た", count: 5, runs: 1 },
	]);
	expect(
		missedCharacters(
			[
				run({
					errorGraphemes: [
						{ grapheme: "a", count: 1 },
						{ grapheme: "b", count: 1 },
					],
				}),
			],
			1,
		),
	).toHaveLength(1);
	expect(missedCharacters([run()])).toEqual([]);
});

test("runs are grouped by text with its title, newest first; deleted texts are one group", () => {
	const rows = byText(
		[
			run({ textId: "a", at: T, cpm: 100 }),
			run({ textId: "a", at: T + DAY, cpm: 200, completed: false }),
			run({ textId: "b", at: T + 2 * DAY, cpm: 50 }),
			run({ textId: null, at: T - DAY }),
			run({ textId: null, at: T - 2 * DAY }),
			run({ textId: "gone", at: T + 3 * DAY }),
		],
		{ a: "Aozora", b: "News" },
	);
	expect(rows.map((r) => [r.textId, r.title, r.runs])).toEqual([
		["gone", null, 1],
		["b", "News", 1],
		["a", "Aozora", 2],
		[null, null, 2],
	]);
	const a = rows.find((r) => r.textId === "a");
	expect(a).toMatchObject({ completed: 1, cpm: 150, bestCpm: 200, lastAt: T + DAY });
	expect(byText([run(), run({ textId: "x" }), run({ textId: "y" })], {}, 2)).toHaveLength(2);
});

test("a round top for an axis", () => {
	expect(niceMax(0)).toBe(10);
	expect(niceMax(-3)).toBe(10);
	expect(niceMax(7)).toBe(10);
	expect(niceMax(10)).toBe(10);
	expect(niceMax(11)).toBe(20);
	expect(niceMax(150)).toBe(200);
	expect(niceMax(230)).toBe(500);
	expect(niceMax(501)).toBe(1000);
	expect(niceMax(0.3)).toBeCloseTo(0.5);
});
