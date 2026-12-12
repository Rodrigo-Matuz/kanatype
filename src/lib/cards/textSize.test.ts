import { expect, test } from "bun:test";
import { cardScale, DEFAULT_CARD_SIZE, parseCardSize, stepCardSize } from "./textSize";

test("an unknown or missing size is the normal size", () => {
	for (const raw of [null, "", "5", "-1", "2.5", "big", "02"]) {
		expect(parseCardSize(raw), String(raw)).toBe(DEFAULT_CARD_SIZE);
	}
	expect(parseCardSize("0")).toBe(0);
	expect(parseCardSize("4")).toBe(4);
});

test("steps stop at the smallest and the largest size", () => {
	expect(stepCardSize(0, -1)).toBe(0);
	expect(stepCardSize(4, 1)).toBe(4);
	expect(stepCardSize(2, 1)).toBe(3);
	expect(stepCardSize(2, -1)).toBe(1);
});

test("the normal size is 1 and each step is bigger than the last", () => {
	expect(cardScale(DEFAULT_CARD_SIZE)).toBe(1);
	const scales = ([0, 1, 2, 3, 4] as const).map(cardScale);
	expect([...scales].sort((a, b) => a - b)).toEqual(scales);
});
