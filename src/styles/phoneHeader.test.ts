import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";
import rawHeader from "../components/layout/Header.tsx?raw";

const css = rawCss.replace(/\r\n/g, "\n");
const header = rawHeader.replace(/\r\n/g, "\n");

test("only the desktop app wraps a crowded header; a phone tightens it and keeps one row", () => {
	expect(header).toContain("const wrapped = crowded && windowControls;");
	expect(header).toContain("const tight = crowded && !windowControls;");
});

test("the compact toggles can shrink, and a tight header drops the brand mark before cutting labels", () => {
	expect(css).toMatch(
		/\.app-header\[data-compact="true"\] \.script-switcher button \{[^}]*min-width: 0; flex: 0 1 auto;[^}]*text-overflow: ellipsis;/,
	);
	expect(css).toContain(
		'.app-header[data-measuring][data-compact="true"] .script-switcher button { flex: none; }',
	);
	expect(css).toContain(
		'.app-header[data-compact="true"][data-tight="true"][data-mode="practice"] .header-leading { display: none; }',
	);
});
