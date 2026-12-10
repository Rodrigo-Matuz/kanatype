import { expect, test } from "bun:test";
import rawCss from "../App.css?raw";
import { WIDE_LAYOUT_MIN_WIDTH, WIDE_LAYOUT_QUERY } from "./layout";

// A Windows checkout has CRLF line endings.
const css = rawCss.replace(/\r\n/g, "\n");

test("the wide layout starts at the same width in code and in CSS", () => {
	expect(WIDE_LAYOUT_QUERY).toBe(`(min-width: ${WIDE_LAYOUT_MIN_WIDTH}px)`);
	expect(css).toContain(`@media ${WIDE_LAYOUT_QUERY} {\n  .practice-main[data-layout="wide"]`);
});
