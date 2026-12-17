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
	expect(css).toContain(`@media ${WIDE_LAYOUT_QUERY} {\n  .practice-main[data-layout="wide"]`);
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
