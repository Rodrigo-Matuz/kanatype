import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");

test("the compact (phone) header drops the All button and keeps the theme toggle beside the menu", () => {
	expect(css).toContain('.app-header[data-compact="true"] .script-all { display: none; }');
	// The theme toggle used to be hidden here to make room; it must stay visible now.
	expect(css).not.toMatch(/data-compact="true"\] \.header-theme-toggle \{[^}]*display: none/);
});
