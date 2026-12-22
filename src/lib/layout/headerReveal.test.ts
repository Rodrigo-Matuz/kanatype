import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { headerHidden } from "./headerReveal";

test("the header leaves on the way down and returns at the first move up", () => {
	expect(headerHidden(0, 40, 72)).toBe(false);
	expect(headerHidden(100, 200, 72)).toBe(true);
	expect(headerHidden(900, 890, 72)).toBe(false);
	expect(headerHidden(900, 897, 72)).toBeNull();
	// Back at the top it is simply there.
	expect(headerHidden(80, 60, 72)).toBe(false);
});

test("only the browser and phone header hides; keyboard focus inside keeps it", () => {
	const css = readFileSync(new URL("../../app/App.css", import.meta.url), "utf8");
	expect(css).toContain("html:not([data-window-chrome]) .app-header { position: sticky; top: 0;");
	expect(css).toContain(".app-header[data-hidden]:not(:has(:focus-visible))");
});
