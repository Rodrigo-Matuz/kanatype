import { expect, test } from "bun:test";
import {
	isLastScript,
	LENGTH_ASK_SEVERAL,
	LENGTH_MAX,
	LENGTH_MAY_FALL_SHORT,
	LENGTH_MIN,
	LENGTH_STOPS,
	lengthWarning,
	nearestStop,
	needsGrammarKana,
	parseLength,
	SCRIPT_NAMES,
	SCRIPTS_DEFAULT,
	scriptChoice,
	stepLength,
	textPrompt,
	toggleScript,
} from "./aiPrompt";

const text = {
	emptyRequest: "(Describe the text.)",
	length: "About 300 Japanese characters.",
	rules: ["Only Japanese", "Plain text"],
	output: "Reply with only the text.",
};

test("the request comes first, then the length, the rules and how to answer", () => {
	expect(textPrompt("  A cat at a station  ", text)).toBe(
		[
			"A cat at a station",
			"",
			"About 300 Japanese characters.",
			"- Only Japanese",
			"- Plain text",
			"",
			"Reply with only the text.",
		].join("\n"),
	);
});

test("an empty request leaves a line to fill", () => {
	expect(textPrompt("", text).startsWith("(Describe the text.)\n\nAbout 300")).toBe(true);
});

test("the slider runs from 50 to 10,000 in rising steps that include the usual lengths", () => {
	expect(LENGTH_STOPS[0]).toBe(LENGTH_MIN);
	expect(LENGTH_STOPS[LENGTH_STOPS.length - 1]).toBe(LENGTH_MAX);
	for (let index = 1; index < LENGTH_STOPS.length; index++) {
		expect(LENGTH_STOPS[index]).toBeGreaterThan(LENGTH_STOPS[index - 1]);
	}
	for (const usual of [100, 300, 800, 1000, 3000]) expect(LENGTH_STOPS).toContain(usual);
	// Most of the bar is for the lengths people ask for, not for the huge ones.
	expect(nearestStop(1000) / (LENGTH_STOPS.length - 1)).toBeGreaterThan(0.3);
});

test("an exact length lands on the nearest stop", () => {
	expect(LENGTH_STOPS[nearestStop(300)]).toBe(300);
	expect(LENGTH_STOPS[nearestStop(310)]).toBe(300);
	expect(LENGTH_STOPS[nearestStop(1)]).toBe(LENGTH_MIN);
	expect(LENGTH_STOPS[nearestStop(999_999)]).toBe(LENGTH_MAX);
});

test("the length box accepts whole numbers from 50 to 10,000 and nothing else", () => {
	expect(parseLength("300")).toBe(300);
	expect(parseLength(" 1 000 ")).toBe(1000);
	expect(parseLength("10,000")).toBe(10_000);
	expect(parseLength("50")).toBe(50);
	for (const bad of ["", "49", "10001", "abc", "-5", "1e3", "300x"]) {
		expect(parseLength(bad)).toBeNull();
	}
});

test("the warning grows in steps: none, may fall short, ask for several", () => {
	expect(lengthWarning(LENGTH_MIN)).toBe("none");
	expect(lengthWarning(LENGTH_MAY_FALL_SHORT)).toBe("none");
	expect(lengthWarning(LENGTH_MAY_FALL_SHORT + 1)).toBe("short");
	expect(lengthWarning(LENGTH_ASK_SEVERAL)).toBe("short");
	expect(lengthWarning(LENGTH_ASK_SEVERAL + 1)).toBe("several");
	expect(lengthWarning(LENGTH_MAX)).toBe("several");
});

test("the arrow buttons move by an even step: 100 up to 1,000, then 500", () => {
	const up: number[] = [];
	for (let at = LENGTH_MIN; at < LENGTH_MAX; at = stepLength(at, 1)) up.push(stepLength(at, 1));
	expect(up).toEqual([
		100, 200, 300, 400, 500, 600, 700, 800, 900, 1000, 1500, 2000, 2500, 3000, 3500, 4000, 4500,
		5000, 5500, 6000, 6500, 7000, 7500, 8000, 8500, 9000, 9500, 10000,
	]);
	const down: number[] = [];
	for (let at = LENGTH_MAX; at > LENGTH_MIN; at = stepLength(at, -1))
		down.push(stepLength(at, -1));
	expect(down).toEqual([
		9500, 9000, 8500, 8000, 7500, 7000, 6500, 6000, 5500, 5000, 4500, 4000, 3500, 3000, 2500,
		2000, 1500, 1000, 900, 800, 700, 600, 500, 400, 300, 200, 100, 50,
	]);
});

test("a step stops at the ends, and a value between two steps snaps to the next one", () => {
	expect(stepLength(LENGTH_MIN, -1)).toBe(LENGTH_MIN);
	expect(stepLength(LENGTH_MAX, 1)).toBe(LENGTH_MAX);
	expect(stepLength(9999, 1)).toBe(LENGTH_MAX);
	expect(stepLength(60, -1)).toBe(LENGTH_MIN);
	// The box takes any whole number: 333 goes to 400 up and 300 down, never to 433 or 233.
	expect(stepLength(333, 1)).toBe(400);
	expect(stepLength(333, -1)).toBe(300);
	expect(stepLength(1234, 1)).toBe(1500);
	expect(stepLength(1234, -1)).toBe(1000);
	// A step lands on 1,000 from both sides, and leaves it by the size of the side it goes to.
	expect(stepLength(999, 1)).toBe(1000);
	expect(stepLength(1001, -1)).toBe(1000);
	expect(stepLength(1000, 1)).toBe(1500);
	expect(stepLength(1000, -1)).toBe(900);
	// A value already on a step moves to the next one, not nowhere.
	expect(stepLength(300, 1)).toBe(400);
	expect(stepLength(300, -1)).toBe(200);
});

test("every mix of the three scripts has its own choice, and all three is the default", () => {
	const choices = new Set<string>();
	for (let mask = 1; mask < 8; mask++)
		choices.add(
			scriptChoice({ hiragana: !!(mask & 1), katakana: !!(mask & 2), kanji: !!(mask & 4) }),
		);
	expect([...choices].sort()).toEqual(["h", "hj", "hk", "hkj", "j", "k", "kj"]);
	expect(scriptChoice(SCRIPTS_DEFAULT)).toBe("hkj");
	expect(SCRIPT_NAMES).toEqual(["hiragana", "katakana", "kanji"]);
});

test("the last script that is on cannot be turned off, any other can", () => {
	const only = { hiragana: true, katakana: false, kanji: false };
	expect(isLastScript(only, "hiragana")).toBe(true);
	expect(isLastScript(only, "katakana")).toBe(false);
	expect(toggleScript(only, "hiragana")).toBe(only);
	expect(toggleScript(only, "kanji")).toEqual({ hiragana: true, katakana: false, kanji: true });
	expect(toggleScript(SCRIPTS_DEFAULT, "katakana")).toEqual({
		hiragana: true,
		katakana: false,
		kanji: true,
	});
});

test("kanji without hiragana is the case that needs the grammar kana", () => {
	expect(needsGrammarKana({ hiragana: false, katakana: false, kanji: true })).toBe(true);
	expect(needsGrammarKana({ hiragana: false, katakana: true, kanji: true })).toBe(true);
	expect(needsGrammarKana({ hiragana: true, katakana: false, kanji: true })).toBe(false);
	expect(needsGrammarKana(SCRIPTS_DEFAULT)).toBe(false);
});
