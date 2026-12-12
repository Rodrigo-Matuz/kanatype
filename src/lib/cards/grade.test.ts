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

test("a hint shows the first letter of each word and hides the rest", () => {
	expect(hintFor("ten thousand")).toBe("t·· t·······");
	expect(hintFor("犬")).toBe("犬");
	expect(hintFor("  a  b ")).toBe("a b");
	expect(hintFor("")).toBe("");
});
