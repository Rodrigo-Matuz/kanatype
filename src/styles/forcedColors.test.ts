import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");
const block = css.slice(css.indexOf("@media (forced-colors: active)"));

test("contrast themes show what is selected and switched on with system colours", () => {
	for (const part of [
		'[aria-pressed="true"]',
		'[aria-selected="true"]',
		'.setting-switch[aria-checked="true"] .setting-switch-track',
		".results-bar-fill",
		"Highlight",
		"HighlightText",
	]) {
		expect(block).toContain(part);
	}
});
