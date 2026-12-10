import { expect, test } from "bun:test";
import {
	baseViewport,
	clampLevel,
	DEFAULT_ZOOM_FACTORS,
	fitLevel,
	levelAfterKey,
	parseFactors,
	percentLabel,
	scaleFor,
	zoomKey,
} from "./zoom";

const key = (k: string, extra: Record<string, unknown> = {}) =>
	zoomKey({ key: k, code: "", ctrlKey: true, metaKey: false, altKey: false, ...extra } as never);

test("level 2 is today's size and levels stay between 1 and 5", () => {
	expect(scaleFor(2)).toBe(1);
	expect(DEFAULT_ZOOM_FACTORS).toHaveLength(5);
	expect(clampLevel(0)).toBe(1);
	expect(clampLevel(9)).toBe(5);
	expect(clampLevel(Number.NaN)).toBe(2);
	expect(percentLabel(4)).toBe("130%");
});

test("zoom keys: plus (also =), minus, 0 and the numpad; not without Ctrl or with Alt", () => {
	expect(key("+")).toBe("in");
	expect(key("=")).toBe("in");
	expect(key("", { code: "NumpadAdd" })).toBe("in");
	expect(key("-")).toBe("out");
	expect(key("", { code: "NumpadSubtract" })).toBe("out");
	expect(key("0")).toBe("reset");
	expect(key("+", { ctrlKey: false })).toBeNull();
	expect(key("+", { ctrlKey: false, metaKey: true })).toBe("in");
	expect(key("+", { altKey: true })).toBeNull();
	expect(key("a")).toBeNull();
});

test("stepping stays within the range and reset returns to level 2", () => {
	expect(levelAfterKey(5, "in")).toBe(5);
	expect(levelAfterKey(1, "out")).toBe(1);
	expect(levelAfterKey(2, "in")).toBe(3);
	expect(levelAfterKey(4, "reset")).toBe(2);
});

test("a level fits only if the zoomed page keeps a small phone's room", () => {
	const normal = baseViewport(1120, 820, 1);
	expect(fitLevel(5, normal)).toBe(5);
	const minimum = baseViewport(360, 480, 1);
	expect(fitLevel(5, minimum)).toBe(2);
	expect(fitLevel(3, minimum)).toBe(2);
	expect(fitLevel(2, minimum)).toBe(2);
	// Measured while zoomed: 150% of a 1120px window shows 746 CSS pixels.
	expect(baseViewport(746.67, 546.67, 1.5).width).toBeCloseTo(1120, 0);
	expect(fitLevel(1, baseViewport(100, 100, 1))).toBe(1);
});

test("custom factors must be five increasing, sensible numbers", () => {
	expect(parseFactors([0.8, 1, 1.2, 1.4, 1.8])).toEqual([0.8, 1, 1.2, 1.4, 1.8]);
	expect(parseFactors([1, 1, 1.2, 1.4, 1.8])).toBeNull();
	expect(parseFactors([0.1, 1, 1.2, 1.4, 1.8])).toBeNull();
	expect(parseFactors([1, 2, 3])).toBeNull();
	expect(parseFactors("x")).toBeNull();
});
