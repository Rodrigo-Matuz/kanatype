import { expect, test } from "bun:test";
import { scrollShare } from "./scroll";

test("the share is how far the top has moved of what can be scrolled", () => {
	expect(scrollShare(0, 2000, 800)).toBe(0);
	expect(scrollShare(600, 2000, 800)).toBe(0.5);
	expect(scrollShare(1200, 2000, 800)).toBe(1);
});

test("overscroll is clamped, and a page that does not scroll is at zero", () => {
	expect(scrollShare(-40, 2000, 800)).toBe(0);
	expect(scrollShare(1500, 2000, 800)).toBe(1);
	expect(scrollShare(10, 700, 800)).toBe(0);
	expect(scrollShare(0, 800, 800)).toBe(0);
});
