import { expect, test } from "bun:test";
import { JUMP, moveBy, parseCardNumber } from "./navigate";

test("one step wraps round the ends", () => {
	expect(moveBy(0, 5, -1)).toBe(4);
	expect(moveBy(4, 5, 1)).toBe(0);
	expect(moveBy(2, 5, 1)).toBe(3);
});

test("a long jump stops at the first or last card instead of wrapping", () => {
	expect(moveBy(3, 100, JUMP)).toBe(13);
	expect(moveBy(95, 100, JUMP)).toBe(99);
	expect(moveBy(4, 100, -JUMP)).toBe(0);
	expect(moveBy(0, 3, JUMP)).toBe(2);
});

test("an empty list stays at the start", () => {
	expect(moveBy(0, 0, 1)).toBe(0);
	expect(moveBy(0, 0, JUMP)).toBe(0);
});

test("a typed card number is a position only when it is a card", () => {
	expect(parseCardNumber("1", 65)).toBe(0);
	expect(parseCardNumber(" 65 ", 65)).toBe(64);
	for (const bad of ["", "0", "66", "-3", "2.5", "abc", "1e3", "٣"]) {
		expect(parseCardNumber(bad, 65), bad).toBeNull();
	}
});
