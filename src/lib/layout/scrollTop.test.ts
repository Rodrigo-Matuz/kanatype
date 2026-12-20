import { expect, test } from "bun:test";
import { initialScrollTop, nextScrollTop, type ScrollTopState } from "./scrollTop";

const VIEWPORT = 800;
const scroll = (state: ScrollTopState, ...positions: number[]) =>
	positions.reduce((current, y) => nextScrollTop(current, y, VIEWPORT), state);

test("scrolling down never shows the button", () => {
	expect(scroll(initialScrollTop(), 200, 900, 1800, 3000).visible).toBe(false);
});

test("a short scroll up after going far down shows it", () => {
	const deep = scroll(initialScrollTop(), 1000, 2000, 3000);
	expect(scroll(deep, 2990).visible).toBe(false);
	expect(scroll(deep, 2990, 2960, 2940).visible).toBe(true);
});

test("scrolling down again or reaching the top hides it", () => {
	const shown = scroll(initialScrollTop(), 1500, 3000, 2900);
	expect(shown.visible).toBe(true);
	expect(scroll(shown, 2910).visible).toBe(true);
	expect(scroll(shown, 2910, 2960).visible).toBe(false);
	expect(scroll(shown, 1200, 300).visible).toBe(false);
});

test("near the top there is nothing to offer", () => {
	expect(scroll(initialScrollTop(), 700, 640).visible).toBe(false);
});
