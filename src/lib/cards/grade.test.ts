import { expect, test } from "bun:test";
import { gradeCard, hintFor, isSimple } from "./grade";
import type { CardRecord } from "./library";
import { NEW_MEMORY } from "./memory";

const card = (answers: string[], memory = NEW_MEMORY): CardRecord => ({
	id: "c",
	deck: [],
	front: "犬",
	answers,
	tags: [],
	createdAt: 0,
	memory,
});

test("a card with no answers is simple", () => {
	expect(isSimple(card([]))).toBe(true);
	expect(isSimple(card(["dog"]))).toBe(false);
});

test("a typed answer is scored from what was typed, and moves the memory", () => {
	const graded = gradeCard(card(["ten thousand"]), {
		kind: "typed",
		typed: "Ten Thousand",
		hinted: false,
	});
	expect(graded.result).toBe(1);
	expect(graded.match?.verdict).toBe("exact");
	expect(graded.memory).toEqual({ strength: 1, seen: 1, times: [] });
	const wrong = gradeCard(card(["ten thousand"]), {
		kind: "typed",
		typed: "banana",
		hinted: false,
	});
	expect(wrong.result).toBe(0);
});

test("a hint caps what a typed answer can earn", () => {
	const graded = gradeCard(card(["dog"]), { kind: "typed", typed: "dog", hinted: true });
	expect(graded.result).toBe(0.5);
});

test("remembering a simple card is timed and the time is kept; forgetting is not", () => {
	const quick = gradeCard(card([]), { kind: "remembered", remembered: true, timeMs: 1500 });
	expect(quick.result).toBe(1);
	expect(quick.memory.times).toEqual([1500]);
	const slow = gradeCard(card([]), { kind: "remembered", remembered: true, timeMs: 60_000 });
	expect(slow.result).toBe(0.5);
	const missed = gradeCard(card([]), { kind: "remembered", remembered: false, timeMs: 900 });
	expect(missed.result).toBe(0);
	expect(missed.memory.times).toEqual([]);
});

test("skipping counts as not known and keeps no time", () => {
	const graded = gradeCard(card(["dog"], { strength: 0.8, seen: 3, times: [] }), {
		kind: "skipped",
	});
	expect(graded.result).toBe(0);
	expect(graded.memory.strength).toBeCloseTo(0.4, 10);
	expect(graded.match).toBeNull();
});

test("a hint shows about 30% of the letters, spread through the answer", () => {
	// 10 letters: 3 shown, none of them forced to be the first.
	const hint = hintFor("strawberry");
	expect(hint.replace(/·/g, "")).toHaveLength(3);
	expect(hint).toHaveLength(10);
	expect(hintFor("0123456789")).toBe("·1···5··8·");
	expect(hintFor("abc")).toBe("·b·");
	expect(hintFor("ten thousand").replace(/[·\s]/g, "")).toHaveLength(3);
});

test("a hint keeps the spaces, never shows a whole answer, and copes with tiny ones", () => {
	expect(hintFor("ice cream")).toMatch(/^[a-z·]{3} [a-z·]{5}$/);
	expect(hintFor("ab").replace(/·/g, "")).toHaveLength(1);
	expect(hintFor("a")).toBe("·");
	expect(hintFor("犬")).toBe("·");
	expect(hintFor("  ")).toBe("");
	expect(hintFor("")).toBe("");
	for (const word of ["a", "ab", "abc", "abcd", "abcde", "hello world", "いぬ", "ごはん"]) {
		expect(hintFor(word)).not.toBe(word);
		expect(hintFor(word)).toHaveLength(word.length);
	}
});

test("the share of letters shown is near 30% for longer answers", () => {
	for (const n of [10, 20, 30, 50]) {
		const word = Array.from({ length: n }, (_, i) => String.fromCharCode(97 + (i % 26))).join(
			"",
		);
		const shown = hintFor(word).replace(/·/g, "").length;
		expect(shown).toBe(Math.floor(n * 0.3));
	}
});

test("a right answer typed with a hint reports what it would have scored, and times are whole milliseconds", () => {
	const hinted = gradeCard(card(["dog"]), { kind: "typed", typed: "dog", hinted: true });
	expect(hinted.match?.verdict).toBe("partial");
	expect(hinted.uncapped?.verdict).toBe("exact");
	const plain = gradeCard(card(["dog"]), { kind: "typed", typed: "dog", hinted: false });
	expect(plain.uncapped?.verdict).toBe("exact");
	const timed = gradeCard(card([]), { kind: "remembered", remembered: true, timeMs: 1234.567 });
	expect(timed.memory.times).toEqual([1235]);
});
