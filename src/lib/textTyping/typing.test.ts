import { expect, test } from "bun:test";
import { graphemes } from "./segment";
import {
	applyInput,
	beginTyping,
	cellStatus,
	createTyping,
	finishTyping,
	IDLE_GAP_MS,
	isExact,
	metrics,
	usesWordSpaces,
} from "./typing";

const T0 = 1_000_000;

test("typing the passage correctly finishes the run and reports every number", () => {
	let state = createTyping("abc");
	state = applyInput(state, "a", T0);
	state = applyInput(state, "ab", T0 + 20_000);
	state = applyInput(state, "abc", T0 + 40_000);
	expect(isExact(state)).toBe(true);
	expect(state.finishedAt).toBe(T0 + 40_000);
	const m = metrics(state);
	expect(m).toMatchObject({
		characters: 3,
		typed: 3,
		correct: 3,
		incorrect: 0,
		corrected: 0,
		firstTryCorrect: 3,
		firstTryWrong: 0,
		deleted: 0,
		activeMs: 40_000,
		completed: true,
		accuracy: 1,
	});
	// 3 correct in 40 s = 4.5 per minute; 3 characters / 5 in 40 s = 0.9 words per minute.
	expect(m.cpm).toBe(4.5);
	expect(m.wpm5).toBe(0.9);
});

test("Japanese is judged one character at a time, and an IME can commit several at once", () => {
	let state = createTyping("ありがとう、世界。");
	state = applyInput(state, "ありが", T0);
	expect(state.typed).toEqual(["あ", "り", "が"]);
	state = applyInput(state, "ありがとう、世界。", T0 + 5000);
	expect(isExact(state)).toBe(true);
	expect(metrics(state).accuracy).toBe(1);
});

test("a wrong character is a first-try mistake, shown incorrect, then corrected after Backspace", () => {
	let state = createTyping("かな");
	state = applyInput(state, "き", T0);
	expect(cellStatus(state, 0)).toBe("incorrect");
	expect(cellStatus(state, 1)).toBe("pending");
	state = applyInput(state, "", T0 + 1000);
	expect(state.deleted).toBe(1);
	state = applyInput(state, "か", T0 + 2000);
	expect(cellStatus(state, 0)).toBe("corrected");
	state = applyInput(state, "かな", T0 + 3000);
	expect(cellStatus(state, 1)).toBe("correct");
	const m = metrics(state);
	expect(m).toMatchObject({
		correct: 2,
		incorrect: 0,
		corrected: 1,
		firstTryCorrect: 1,
		firstTryWrong: 1,
		deleted: 1,
		completed: true,
		accuracy: 0.5,
	});
	expect(m.errorGraphemes).toEqual([{ grapheme: "か", count: 1 }]);
});

test("retyping a position after Backspace never improves the first-try accuracy", () => {
	let state = createTyping("ab");
	state = applyInput(state, "x", T0);
	for (let i = 1; i <= 5; i++) {
		state = applyInput(state, "", T0 + i * 1000);
		state = applyInput(state, "x", T0 + i * 1000 + 500);
	}
	expect(metrics(state)).toMatchObject({ firstTryWrong: 1, firstTryCorrect: 0, accuracy: 0 });
	expect(state.deleted).toBe(5);
});

test("editing a character in the middle changes what is right now, not the first try", () => {
	let state = createTyping("abc");
	state = applyInput(state, "axc", T0);
	expect(metrics(state)).toMatchObject({ firstTryWrong: 1, incorrect: 1, correct: 2 });
	state = applyInput(state, "abc", T0 + 1000);
	expect(cellStatus(state, 1)).toBe("corrected");
	expect(metrics(state)).toMatchObject({
		firstTryWrong: 1,
		firstTryCorrect: 2,
		corrected: 1,
		deleted: 0,
		completed: true,
	});
});

test("anything typed beyond the passage is ignored", () => {
	let state = createTyping("ab");
	state = applyInput(state, "abXYZ", T0);
	expect(state.typed).toEqual(["a", "b"]);
	expect(isExact(state)).toBe(true);
});

test("a finished run does not change", () => {
	let state = createTyping("a");
	state = applyInput(state, "a", T0);
	const done = applyInput(state, "", T0 + 5000);
	expect(done).toBe(state);
	expect(finishTyping(done, T0 + 9000)).toBe(done);
});

test("stopping early ends the run with what was typed, mistakes included", () => {
	let state = createTyping("abcdef");
	state = applyInput(state, "abx", T0);
	state = applyInput(state, "abxd", T0 + 10_000);
	state = finishTyping(state, T0 + 12_000);
	const m = metrics(state);
	expect(state.finishedAt).toBe(T0 + 12_000);
	expect(m).toMatchObject({
		characters: 6,
		typed: 4,
		correct: 3,
		incorrect: 1,
		completed: false,
		activeMs: 12_000,
	});
	expect(m.cpm).toBe(15);
});

test("a pause over thirty seconds is not typing time and is counted as idle", () => {
	let state = createTyping("abcd");
	state = applyInput(state, "a", T0);
	state = applyInput(state, "ab", T0 + 10_000);
	state = applyInput(state, "abc", T0 + 10_000 + IDLE_GAP_MS + 1);
	state = applyInput(state, "abcd", T0 + 10_000 + IDLE_GAP_MS + 1 + 5000);
	const m = metrics(state);
	expect(m.activeMs).toBe(15_000);
	expect(m.idleMs).toBe(IDLE_GAP_MS + 1);
	expect(m.idleGaps).toBe(1);
});

test("starting the clock early counts the time to the first character", () => {
	let state = createTyping("ab");
	state = beginTyping(state, T0);
	state = applyInput(state, "a", T0 + 3000);
	state = applyInput(state, "ab", T0 + 6000);
	expect(metrics(state).activeMs).toBe(6000);
	// Beginning again changes nothing.
	expect(beginTyping(state, T0 + 99_000)).toBe(state);
});

test("a run of under a second has no speed, and an untouched run has no accuracy", () => {
	let state = createTyping("ab");
	expect(metrics(state)).toMatchObject({ cpm: null, wpm5: null, accuracy: null, typed: 0 });
	state = applyInput(state, "ab", T0);
	expect(metrics(state)).toMatchObject({ cpm: null, accuracy: 1 });
});

test("words per minute only for scripts written with spaces", () => {
	expect(usesWordSpaces(graphemes("The quick brown fox"))).toBe(true);
	expect(usesWordSpaces(graphemes("吾輩は猫である"))).toBe(false);
	expect(usesWordSpaces(graphemes("ありがとうございます"))).toBe(false);
	expect(usesWordSpaces(graphemes("カタカナー"))).toBe(false);
	expect(usesWordSpaces(graphemes("12345 !?"))).toBe(false);
	let state = createTyping("吾輩は猫である");
	state = applyInput(state, "吾輩は猫である", T0 + 60_000);
	state = { ...state, activeMs: 60_000 };
	expect(metrics(state)).toMatchObject({ cpm: 7, wpm5: null });
});

test("a composed accent matches a decomposed one typed in, and emoji count once", () => {
	let state = createTyping("caf\u00e9 👨\u200D👩\u200D👧");
	state = applyInput(state, "cafe\u0301 👨\u200D👩\u200D👧", T0);
	expect(isExact(state)).toBe(true);
	expect(metrics(state).characters).toBe(6);
});

test("Enter is a character: a passage with a line break needs it", () => {
	let state = createTyping("one\ntwo");
	state = applyInput(state, "one two", T0);
	expect(metrics(state)).toMatchObject({ incorrect: 1, completed: false });
	state = applyInput(state, "one\ntwo", T0 + 1000);
	expect(isExact(state)).toBe(true);
	// A field that reports Windows line breaks is judged the same.
	let windows = createTyping("one\ntwo");
	windows = applyInput(windows, "one\r\ntwo", T0);
	expect(isExact(windows)).toBe(true);
});

test("the most missed characters are listed, most first", () => {
	let state = createTyping("ああいう");
	state = applyInput(state, "いいえお", T0);
	expect(metrics(state).errorGraphemes).toEqual([
		{ grapheme: "あ", count: 2 },
		{ grapheme: "い", count: 1 },
		{ grapheme: "う", count: 1 },
	]);
});

test("a long passage of thousands of characters is handled quickly", () => {
	const passage = "あいうえお".repeat(1000);
	let state = createTyping(passage);
	const started = performance.now();
	for (let i = 1; i <= 100; i++)
		state = applyInput(state, passage.slice(0, i * 50), T0 + i * 100);
	expect(isExact(state)).toBe(true);
	expect(performance.now() - started).toBeLessThan(1500);
});
