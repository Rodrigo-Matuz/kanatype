import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const block = css.slice(css.indexOf("/* Touch screens and narrow windows: every button"));

test("on touch and narrow screens every button is 44px and long labels wrap", () => {
	expect(block).toContain("@media (pointer: coarse), (max-width: 760px)");
	expect(block).toContain('[data-slot="button"] { min-height: 44px; }');
	expect(block).toContain("white-space: normal");
	expect(css).toContain(
		".settings-content { display: grid; grid-template-columns: minmax(0, 1fr);",
	);
	// The header once had a rule for a class it does not use, which hid the missing size.
	expect(css).not.toContain(".app-header .segmented-control");
});
