import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("the logo and the script buttons take their height from one value", () => {
	expect(css).toContain("width: var(--header-control); height: var(--header-control);");
	expect(css).toContain(".app-header .script-switcher button { height: var(--header-control); }");
	expect(css).toContain(".app-header { --header-control: 40px; }");
	expect(css).toContain("{ .app-header { --header-control: 44px; } }");
	// No rule gives the mark or those buttons a height of their own.
	expect(css).not.toMatch(/\.brand-mark \{ width: \d/);
	expect(css).not.toMatch(/\.script-switcher button \{ height: \d/);
});
