import { expect, test } from "bun:test";
import rawCss from "@/app/App.css?raw";
import {
	LANDSCAPE_MAX_HEIGHT,
	LANDSCAPE_QUERY,
	TWO_COLUMN_QUERY,
	WIDE_LAYOUT_MIN_WIDTH,
	WIDE_LAYOUT_QUERY,
} from "./layout";

// A Windows checkout has CRLF line endings.
const css = rawCss.replace(/\r\n/g, "\n");

test("the wide layout starts at the same width in code and in CSS", () => {
	expect(WIDE_LAYOUT_QUERY).toBe(`(min-width: ${WIDE_LAYOUT_MIN_WIDTH}px)`);
	expect(css).toContain(`@media ${TWO_COLUMN_QUERY} {\n  .practice-main[data-layout="wide"]`);
});

test("a phone held sideways is told apart by its height, the same in code and in CSS", () => {
	expect(LANDSCAPE_QUERY).toBe(
		`(orientation: landscape) and (max-height: ${LANDSCAPE_MAX_HEIGHT}px)`,
	);
	expect(TWO_COLUMN_QUERY).toBe(`${WIDE_LAYOUT_QUERY}, ${LANDSCAPE_QUERY}`);
	// Every landscape block uses exactly this query, so none drifts from the others.
	const blocks = css.match(/@media \(orientation: landscape\)[^{]*\{/g) ?? [];
	expect(blocks.length).toBeGreaterThan(0);
	for (const block of blocks) expect(block).toBe(`@media ${LANDSCAPE_QUERY} {`);
});

test("typing a text sideways with the keyboard up: the passage on the left, the rest on the right", () => {
	const block = css.slice(css.indexOf(`@media ${LANDSCAPE_QUERY} {\n  .text-run.is-keyboard`));
	const end = block.indexOf("\n}\n");
	const rules = block.slice(0, end);
	expect(rules).toContain(".text-run.is-keyboard { display: grid;");
	expect(rules).toContain(
		".text-run.is-keyboard .text-target { grid-column: 1; grid-row: 1 / -1;",
	);
	for (const part of [".text-run-top", ".text-field", ".text-run-bar"]) {
		expect(rules).toContain(`.text-run.is-keyboard ${part} { grid-column: 2;`);
	}
});

test("Cards held sideways: the presenter is two columns, and revising hides the tabs", () => {
	const rules = css.split(`@media ${LANDSCAPE_QUERY} {`).join(" ");
	expect(rules).toContain(".present { display: grid;");
	expect(rules).toContain(".present > .present-card { grid-column: 1; grid-row: 1 / -1;");
	expect(rules).toContain(".cards-main[data-reviewing] .cards-modes { display: none; }");
	expect(rules).toContain(".text-section.review { display: grid;");
});

test("the email windows held sideways: two columns of choices and buttons that stay in view", () => {
	const rules = css.split(`@media ${LANDSCAPE_QUERY} {`).join(" ");
	expect(rules).toContain(".plus-pick { display: grid; grid-template-columns: 1fr 1fr;");
	expect(rules).toContain(".plus-dialog .plus-actions { position: sticky; bottom: -14px;");
});

test("Practice held sideways: the prompt starts under the status bar, and with the keyboard up the page is the visible part", () => {
	const rules = css.split(`@media ${LANDSCAPE_QUERY} {`).join(" ");
	// The status bar strip covers the top safe-top: the sticky prompt is placed and sized to clear it.
	expect(rules).toContain(".prompt-slot { position: sticky; top: calc(8px + var(--safe-top));");
	expect(rules).toContain("height: calc(100dvh - 76px - var(--safe-top) - var(--safe-bottom));");
	expect(rules).toContain(".practice-main[data-keyboard] { position: fixed;");
	expect(rules).toContain("top: var(--vv-top, 0px); height: var(--vv-h, 100dvh);");
	expect(rules).toContain(
		".practice-main[data-keyboard] .answer-actions button { min-height: 44px; }",
	);
});

test("the length picker's number box is centred by two equal outer columns", () => {
	// The label and the unit differ in width (and in pt-BR), so a flex row with space-between put
	// the box off centre; equal 1fr sides around an auto middle cannot.
	expect(css).toContain(
		".length-top { display: grid; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);",
	);
	expect(css).toContain(".length-box { display: contents; }");
});

test("the theme and menu icons are bare 44px targets with a 24px glyph", () => {
	expect(css).toContain(
		".app-header .header-icon-button { width: 44px; height: 44px; margin-block: -3px; padding: 0; }",
	);
	expect(css).toContain(".app-header .header-icon-button svg { width: 24px; height: 24px; }");
	// The compact header used to shrink them to 40px, under the 44px touch rule.
	expect(css).not.toContain(".header-icon-button.header-icon-button { width: 40px");
	// Reached or pressed they fill like the window buttons; the focus ring is drawn inside.
	expect(css).toContain(".app-header .header-icon-button:active { background: var(--muted);");
	expect(css).toContain("outline-offset: -4px;");
});

test("a phone held upright: every window leaves a gap above and below, with the cards window's width", () => {
	const block = css.slice(css.indexOf("@media (max-width: 760px) and (orientation: portrait) {"));
	expect(block).toContain(
		"min(70dvh, calc(100dvh - 24px - var(--safe-top) - var(--safe-bottom)))",
	);
	expect(block).toContain(".plus-dialog { height: min(70dvh");
	// The buttons of a window stay in view at the bottom.
	expect(block).toContain(
		".dialog-x .dialog-actions, .dialog-x form > .text-actions, .plus-dialog .plus-actions {",
	);
	// The email windows used to be 70% wide on a phone; they now share the cards window's width.
	expect(css).not.toContain("width: max(70%, 280px)");
	// The corner X is on every window (Dialog renders it), shown only on a phone or touch screen.
	expect(css).toContain(".dialog-close { display: none;");
	expect(css).toContain("  .dialog-close { display: grid;");
});
