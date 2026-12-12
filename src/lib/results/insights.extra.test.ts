import { expect, test } from "bun:test";
import type { CardReviewResult } from "@/lib/storage/cardReviewLog";
import type { ChallengeResult } from "@/lib/storage/challengeLog";
import {
	cardChanges,
	cardComparison,
	clearShift,
	typingComparison,
	typingMisses,
} from "./insights";

let n = 0;
const run = (over: Partial<ChallengeResult> = {}): ChallengeResult => ({
	id: `r${++n}`,
	textId: null,
	at: 0,
	characters: 100,
	typed: 100,
	correct: 95,
	incorrect: 0,
	corrected: 5,
	deleted: 0,
	activeMs: 60_000,
	idleMs: 0,
	cpm: 100,
	wpm5: null,
	accuracy: 0.9,
	completed: true,
	errorGraphemes: [],
	...over,
});
const review = (cardId: string | null, result: number): CardReviewResult => ({
	id: `v${++n}`,
	cardId,
	at: 0,
	mode: "typed",
	result,
	firstTry: true,
	hinted: false,
	timeMs: null,
});
const many = <T>(count: number, make: (i: number) => T) =>
	Array.from({ length: count }, (_, i) => make(i));

test("a shift is clear only with enough values, a gap beyond chance and a gap worth reporting", () => {
	const flat = [10, 10.2, 9.8, 10.1, 9.9];
	expect(clearShift(flat, [20, 20.2, 19.8, 20.1, 19.9], 5, () => 1)).toEqual({
		before: 10,
		after: 20,
	});
	// Too few values on one side.
	expect(clearShift(flat, [20, 20, 20, 20], 5, () => 1)).toBeNull();
	// Noisy values: the means differ but the spread says it could be chance.
	expect(clearShift([1, 20, 3, 25, 6], [5, 22, 9, 30, 4], 5, () => 1)).toBeNull();
	// A real but small gap is below what is worth saying.
	expect(
		clearShift(
			flat,
			flat.map((v) => v + 0.3),
			5,
			() => 1,
		),
	).toBeNull();
	// Identical values on both sides never shift.
	expect(clearShift([5, 5, 5, 5, 5], [5, 5, 5, 5, 5], 5, () => 0.1)).toBeNull();
});

test("typing speed and accuracy are compared with the period before only when clearly different", () => {
	const before = many(6, (i) => run({ cpm: 80 + (i % 2), accuracy: 0.8 + (i % 2) * 0.01 }));
	const now = many(6, (i) => run({ cpm: 105 + (i % 2), accuracy: 0.9 + (i % 2) * 0.01 }));
	const found = typingComparison(now, before);
	expect(found.map((i) => i.kind)).toEqual(["typingSpeed", "typingAccuracy"]);
	expect(found[0]).toMatchObject({ direction: "faster" });
	expect(found[1]).toMatchObject({ direction: "up" });
	expect(
		typingComparison(before, now).map((i) => (i as { direction: string }).direction),
	).toEqual(["slower", "down"]);
	// Four runs is too few; a 10% change in speed is not enough.
	expect(typingComparison(now.slice(0, 4), before)).toEqual([]);
	const close = many(6, (i) => run({ cpm: 88 + (i % 2), accuracy: 0.8 + (i % 2) * 0.01 }));
	expect(typingComparison(close, before)).toEqual([]);
	// Runs with no speed are left out of the count.
	expect(
		typingComparison(
			many(6, () => run({ cpm: null, accuracy: null })),
			before,
		),
	).toEqual([]);
});

test("a character missed in most runs is called out, with its count of runs", () => {
	const miss = (...g: string[]) =>
		run({ errorGraphemes: g.map((grapheme) => ({ grapheme, count: 2 })) });
	const runs = [miss("け", "さ"), miss("け"), miss("け", "さ"), miss("さ"), miss("た")];
	expect(typingMisses(runs)).toEqual([
		{ kind: "typingMiss", grapheme: "け", runs: 3, of: 5 },
		{ kind: "typingMiss", grapheme: "さ", runs: 3, of: 5 },
	]);
	// Too few runs, or not in half of them.
	expect(typingMisses(runs.slice(0, 3))).toEqual([]);
	expect(typingMisses([...runs, run(), run(), run(), run(), run()])).toEqual([]);
});

test("the card score is compared with the period before only with enough reviews and a clear gap", () => {
	const before = many(30, (i) => review("a", 0.5 + (i % 2) * 0.1));
	const now = many(30, (i) => review("a", 0.8 + (i % 2) * 0.1));
	const found = cardComparison(now, before);
	expect(found).toHaveLength(1);
	expect(found[0]).toMatchObject({ kind: "cardScore", direction: "up" });
	expect(cardComparison(before, now)[0]).toMatchObject({ direction: "down" });
	expect(cardComparison(now.slice(0, 29), before)).toEqual([]);
	expect(cardComparison(before, before)).toEqual([]);
});

test("a card that went from weak to known, or back, is named; others and deleted cards are not", () => {
	const fronts = { a: "犬", b: "水", c: "木", d: "山" };
	const three = (id: string | null, score: number) => many(3, () => review(id, score));
	const before = [
		...three("a", 0.2),
		...three("b", 0.9),
		...three("c", 0.6),
		...three("d", 0.2),
		...three("gone", 0.1),
		...three(null, 0.1),
		...many(2, () => review("a2", 0.1)),
	];
	const now = [
		...three("a", 0.9),
		...three("b", 0.3),
		...three("c", 0.9),
		...three("d", 0.5),
		...three("gone", 0.9),
		...three(null, 0.9),
		...many(5, () => review("a2", 0.9)),
	];
	const found = cardChanges(now, before, { ...fronts, a2: "火" });
	expect(found.map((i) => [i.kind, (i as { front: string }).front])).toEqual([
		["cardImproved", "犬"],
		["cardSlipping", "水"],
	]);
	// Only two reviews in the earlier period: not enough to say.
	expect(found.some((i) => (i as { front: string }).front === "火")).toBe(false);
});
