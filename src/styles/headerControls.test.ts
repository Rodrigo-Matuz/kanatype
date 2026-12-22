import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");

/** The text of the first rule whose selector is exactly `selector`. */
function ruleOf(selector: string): string {
	const start = css.indexOf(`\n${selector} {`);
	expect(start).toBeGreaterThan(-1);
	return css.slice(start, css.indexOf("}", start));
}

test("the window buttons reach the header's edges by using the header's own padding, whatever the state", () => {
	const controls = ruleOf(".app-header[data-window-buttons] .window-controls");
	// A fixed -16px or -10px left a gap under the close button whenever the padding was something else
	// (compact header, a phone held sideways, the banner above it).
	expect(controls).toContain(
		"margin-block: calc(-1 * var(--pad-t)) calc(-1 * var(--pad-bottom))",
	);
	expect(css).not.toMatch(/window-controls \{[^}]*margin-block: -\d+px/);
	const header = ruleOf(".app-header");
	expect(header).toContain("padding: var(--pad-t) ");
	expect(header).toContain("var(--pad-bottom)");
});

test("every state that changes the header's padding changes the variables, not a second padding", () => {
	for (const state of [
		'.app-header[data-compact="true"] {',
		'.app-header, .app-header[data-compact="true"] { --pad-top: 4px',
		".plus-banner + .app-header {",
	]) {
		const at = css.indexOf(state);
		expect(at).toBeGreaterThan(-1);
		const rule = css.slice(at, css.indexOf("}", at));
		expect(rule).toContain("--pad-");
	}
});

test("the wrapped row of toggles keeps its right margin when there are window buttons", () => {
	expect(
		ruleOf(
			'.app-header[data-compact="true"][data-wrap="true"][data-window-buttons] .script-switcher',
		),
	).toContain("padding-right: 12px");
});
