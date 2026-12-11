import { expect, test } from "bun:test";
import type { CharacterTotals, UsageTotals } from "@/lib/storage/learningStore";
import {
	comparison,
	confusions,
	improvements,
	KANA_ROWS,
	MIN_COMPARE,
	rowOf,
	rowPatterns,
} from "./insights";
import { emptyTotals } from "./stats";

const totals = (over: Partial<UsageTotals>): UsageTotals => ({ ...emptyTotals(), ...over });
const ch = (promptKey: string, answered: number, firstTryCorrect: number): CharacterTotals => ({
	promptKey,
	...totals({ answered, firstTryCorrect }),
});

test("a wrong answer repeated three times for one prompt is a confusion; fewer is not", () => {
	const mistakes = [
		...Array.from({ length: 3 }, () => ({ promptKey: "hiragana:め", labels: ["nu"] })),
		{ promptKey: "hiragana:め", labels: ["x"] },
		{ promptKey: "hiragana:め", labels: ["NU"] }, // same answer, other case
		{ promptKey: "hiragana:ぬ", labels: ["me", "me"] },
		{ promptKey: "hiragana:ぬ", labels: ["me"] },
	];
	const chars = [ch("hiragana:め", 20, 10), ch("hiragana:ぬ", 20, 10)];
	const found = confusions(mistakes, chars);
	expect(found).toEqual([
		{ kind: "confusion", promptKey: "hiragana:め", answer: "nu", count: 4 },
	]);
	// Two "me" for ぬ: below the threshold (a repeated label in one answer counts once).
	expect(confusions(mistakes, [ch("hiragana:め", 9, 1)])).toEqual([]);
});

test("a prompt's row is found for hiragana, katakana, pairs, voiced and small kana", () => {
	expect(rowOf("hiragana:き")).toBe("か");
	expect(rowOf("hiragana:ぎ")).toBe("か");
	expect(rowOf("katakana:ザ")).toBe("さ");
	expect(rowOf("pair:ぱ")).toBe("は");
	expect(rowOf("hiragana:ゃ")).toBe("や");
	expect(rowOf("hiragana:ん")).toBe("わ");
	expect(rowOf("kanji-meaning:日")).toBeNull();
	expect(KANA_ROWS.join("")).toHaveLength(46 - 0 + 0);
});

test("a row is reported only when its range is clearly below the rest, with enough answers", () => {
	const rest = ["あ", "い", "う", "え", "お", "か", "き", "く"].map((k) =>
		ch(`hiragana:${k}`, 20, 18),
	);
	const hard = ["さ", "し", "す"].map((k) => ch(`hiragana:${k}`, 20, 8));
	const found = rowPatterns([...rest, ...hard]);
	expect(found).toHaveLength(1);
	expect(found[0]).toMatchObject({ kind: "row", row: "さ" });
	// Close results: ranges overlap, nothing said.
	const close = ["さ", "し", "す"].map((k) => ch(`hiragana:${k}`, 20, 17));
	expect(rowPatterns([...rest, ...close])).toEqual([]);
	// Too few answers in the row.
	expect(rowPatterns([...rest, ch("hiragana:さ", 10, 0)])).toEqual([]);
});

test("a character is improved when its range is now entirely above the old one", () => {
	const before = [ch("hiragana:あ", 20, 6), ch("hiragana:い", 20, 10), ch("hiragana:う", 5, 0)];
	const now = [ch("hiragana:あ", 30, 28), ch("hiragana:い", 20, 12), ch("hiragana:う", 30, 30)];
	expect(improvements(now, before)).toEqual([
		{ kind: "improved", promptKey: "hiragana:あ", before: 0.3, after: 28 / 30 },
	]);
});

test("accuracy and speed are compared only with enough answers on both sides", () => {
	const before = totals({
		answered: 100,
		firstTryCorrect: 60,
		responseCount: 100,
		responseMsSum: 300_000,
	});
	const better = totals({
		answered: 100,
		firstTryCorrect: 85,
		responseCount: 100,
		responseMsSum: 200_000,
	});
	expect(comparison(better, before)).toEqual([
		{ kind: "accuracy", direction: "up", before: 0.6, after: 0.85 },
		{ kind: "speed", direction: "faster", beforeMs: 3000, afterMs: 2000 },
	]);
	const worse = totals({
		answered: 100,
		firstTryCorrect: 35,
		responseCount: 100,
		responseMsSum: 310_000,
	});
	expect(comparison(worse, before).map((i) => i.kind === "accuracy" && i.direction)).toEqual([
		"down",
	]);
	// A 3-point difference is inside both ranges; a 3% speed change is below the threshold.
	const same = totals({
		answered: 100,
		firstTryCorrect: 63,
		responseCount: 100,
		responseMsSum: 309_000,
	});
	expect(comparison(same, before)).toEqual([]);
	// Too few answers on one side.
	const few = totals({
		answered: MIN_COMPARE - 1,
		firstTryCorrect: 49,
		responseCount: 49,
		responseMsSum: 49_000,
	});
	expect(comparison(few, before)).toEqual([]);
	expect(comparison(better, few)).toEqual([]);
});
