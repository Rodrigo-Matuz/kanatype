import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

// A Windows checkout has CRLF line endings.
const css = rawCss.replace(/\r\n/g, "\n");

/** The declarations of the first rule whose selector list is exactly `selector`. */
function rule(selector: string): string {
	const start = css.indexOf(`\n${selector} {`);
	expect(start).toBeGreaterThan(-1);
	return css.slice(start, css.indexOf("}", start));
}

test("what a fold hides starts at the fold's own left edge, with no step in", () => {
	// 26 px (the chevron and its gap) used to be added on the left, so the controls were narrower
	// than the buttons around them.
	expect(rule(".disclosure-body")).not.toMatch(/padding:[^;]*26px/);
	expect(rule(".disclosure-body")).toContain("padding: 4px 0 8px;");
	// This rule once tried to cancel the indent from the wrong element and did nothing.
	expect(css).not.toContain(".card-format-body { padding-left: 0; }");
});

test("lists inside folds hang: the number or bullet at the edge, the text a little in", () => {
	for (const list of [".disclosure-steps", ".card-format-body ul", ".mcp-explainer ul"]) {
		const body = rule(list);
		expect(body).toContain("padding: 0;");
		expect(body).toContain("list-style: none;");
	}
	const item = rule(".disclosure-steps li, .card-format-body li, .mcp-explainer li");
	expect(item).toContain("position: relative;");
	expect(item).toContain("padding-left: 1.6em;");
	expect(css).toContain(".disclosure-steps li::before { content: counter(step)");
});
