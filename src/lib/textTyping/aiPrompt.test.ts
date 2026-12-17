import { expect, test } from "bun:test";
import {
	LENGTH_ASK_SEVERAL,
	LENGTH_MAX,
	LENGTH_MAY_FALL_SHORT,
	LENGTH_MIN,
	LENGTH_STOPS,
	lengthWarning,
	nearestStop,
	parseLength,
	textPrompt,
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
