import { expect, test } from "bun:test";
import rawCss from "../App.css?raw";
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
