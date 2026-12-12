import { expect, test } from "bun:test";
import type { CardReviewResult } from "@/lib/storage/cardReviewLog";
import { CARD_MIN_REVIEWS, cardsByDay, cardTotals, hardestCards } from "./cards";

const DAY = 86_400_000;
const T = Date.UTC(2026, 5, 10, 12);
const dayOf = (at: number) => new Date(at).toISOString().slice(0, 10);
let n = 0;
const review = (over: Partial<CardReviewResult> = {}): CardReviewResult => ({
	id: `r${++n}`,
	cardId: "c1",
	at: T,
	mode: "typed",
	result: 1,
	firstTry: true,
	hinted: false,
	timeMs: null,
	...over,
});

test("totals count each way of answering, hints and days, and average only what exists", () => {
	const totals = cardTotals(
		[
			review({ result: 1 }),
			review({ result: 0.5, hinted: true }),
			review({ mode: "remembered", result: 0.9, timeMs: 1000 }),
			review({ mode: "remembered", result: 0.8, timeMs: 3000, at: T + DAY }),
			review({ mode: "remembered", result: 0, timeMs: null }),
			review({ mode: "skipped", result: 0, hinted: true }),
		],
		dayOf,
	);
	expect(totals).toMatchObject({
		reviews: 6,
		typed: 2,
		remembered: 3,
		skipped: 1,
		hinted: 2,
		days: 2,
	});
	expect(totals.score?.n).toBe(6);
	expect(totals.score?.value).toBeCloseTo((1 + 0.5 + 0.9 + 0.8) / 6);
	expect(totals.recall).toEqual({ value: 2000, n: 2 });
});

test("no reviews gives zeros and no averages", () => {
	expect(cardTotals([], dayOf)).toEqual({
		reviews: 0,
		typed: 0,
		remembered: 0,
		skipped: 0,
		hinted: 0,
		score: null,
		recall: null,
		days: 0,
	});
});

test("scores are averaged per day, oldest first", () => {
	const days = cardsByDay(
		[review({ at: T + DAY, result: 0.5 }), review({ result: 1 }), review({ result: 0.5 })],
		dayOf,
	);
	expect(days.map((d) => [d.day, d.reviews, d.score])).toEqual([
		["2026-06-10", 2, 0.75],
		["2026-06-11", 1, 0.5],
	]);
});

test("the hardest cards need enough reviews, exist, and are ordered by mean score", () => {
	const fronts = { a: "犬", b: "水", c: "木" };
	const many = (cardId: string | null, results: number[]) =>
		results.map((result) => review({ cardId, result }));
	const hard = hardestCards(
		[
			...many("a", [0, 0.5, 0.5]),
			...many("b", [1, 1, 1, 1]),
			...many("c", [0, 0]),
			...many("gone", [0, 0, 0]),
			...many(null, [0, 0, 0]),
		],
		fronts,
	);
	expect(CARD_MIN_REVIEWS).toBe(3);
	expect(hard.map((h) => [h.front, h.reviews, Math.round(h.score * 100)])).toEqual([
		["犬", 3, 33],
		["水", 4, 100],
	]);
	expect(hardestCards(many("a", [0, 0, 0]), fronts, 0)).toEqual([]);
});
