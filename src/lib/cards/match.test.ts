import { expect, test } from "bun:test";
import { HINT_CAP, matchAnswer, normalize, tokenize } from "./match";

const score = (typed: string, ...accepted: string[]) => matchAnswer(typed, accepted).score;

test("case, spacing, punctuation and width are ignored", () => {
	expect(score("  Ten   THOUSAND! ", "ten thousand")).toBe(1);
	expect(score("ｔｅｎ　ｔｈｏｕｓａｎｄ", "Ten thousand.")).toBe(1);
	expect(normalize("Hello,  world。")).toBe("hello world");
});

test("accents are tolerated but not free", () => {
	const result = matchAnswer("voce", ["você"]);
	expect(result.score).toBe(0.95);
	expect(result.verdict).toBe("close");
	expect(score("você", "você")).toBe(1);
});

test("words in the wrong place count half, so a shuffled answer scores in the middle", () => {
	const shuffled = score("apples I eat", "I eat apples");
	expect(shuffled).toBeLessThan(0.9);
	expect(shuffled).toBeGreaterThan(0.6);
	expect(score("eat apples I", "I eat apples")).toBeLessThan(1);
	// Fully reversed is worse than a single swap.
	expect(score("c b a", "a b c")).toBeLessThan(score("a c b", "a b c"));
});

test("a right word that covers little of a long answer scores low", () => {
	const result = matchAnswer("thousand", ["ten thousand and one"]);
	expect(result.score).toBeLessThanOrEqual(0.41);
	expect(result.verdict).toBe("partial");
	expect(matchAnswer("banana", ["ten thousand and one"]).verdict).toBe("wrong");
});

test("missing or extra words lower the score", () => {
	const full = score("ten thousand", "ten thousand");
	expect(score("ten", "ten thousand")).toBeLessThan(full);
	expect(score("ten thousand dollars", "ten thousand")).toBeLessThan(full);
	expect(score("ten", "ten thousand")).toBeGreaterThan(0);
	expect(score("banana", "ten thousand")).toBe(0);
	expect(score("", "ten thousand")).toBe(0);
});

test("japanese without spaces is compared character by character", () => {
	expect(tokenize("ありがとう")).toEqual(["あ", "り", "が", "と", "う"]);
	expect(score("ありがとう", "ありがとう")).toBe(1);
	const oneOff = score("ありがとお", "ありがとう");
	expect(oneOff).toBeGreaterThan(0.7);
	expect(oneOff).toBeLessThan(1);
	expect(score("とうがりあ", "ありがとう")).toBeLessThan(oneOff);
});

test("a slip in a long word still counts, with a small cost, and short words must be exact", () => {
	const swapped = matchAnswer("thousnad", ["thousand"]);
	expect(swapped.score).toBeCloseTo(0.95, 5);
	expect(matchAnswer("thousnda", ["thousand"]).score).toBe(0);
	const oneLetter = matchAnswer("thousan", ["thousand"]);
	expect(oneLetter.score).toBeCloseTo(0.95, 5);
	expect(oneLetter.verdict).toBe("close");
	expect(score("cta", "cat")).toBe(0);
	expect(score("ten thousan", "ten thousand")).toBeGreaterThan(0.85);
});

test("the best of several accepted answers counts, and says which one", () => {
	const result = matchAnswer("10000", ["ten thousand", "10000", "10,000"]);
	expect(result.score).toBe(1);
	expect(result.answerIndex).toBe(1);
	expect(matchAnswer("10,000", ["ten thousand", "10000"]).score).toBeGreaterThan(0.99);
});

test("a hint caps the score so it never reads as knowing the card", () => {
	const hinted = matchAnswer("ten thousand", ["ten thousand"], true);
	expect(hinted.score).toBe(HINT_CAP);
	expect(hinted.verdict).toBe("partial");
	expect(matchAnswer("ten thousand", ["ten thousand"]).verdict).toBe("exact");
});

test("scores stay between 0 and 1 and order sensibly", () => {
	const typed = ["", "a", "a b", "b a", "a b c", "x y z", "a b c d e", "ab"];
	for (const t of typed) {
		const s = score(t, "a b c");
		expect(s).toBeGreaterThanOrEqual(0);
		expect(s).toBeLessThanOrEqual(1);
	}
	expect(score("a b c", "a b c")).toBeGreaterThan(score("a b", "a b c"));
	expect(score("a b", "a b c")).toBeGreaterThan(score("a", "a b c"));
});
