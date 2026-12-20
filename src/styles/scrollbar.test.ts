import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");

test("the custom scrollbar is only styled for a mouse, never on touch devices", () => {
	const guard = "@media (hover: hover) and (pointer: fine) {";
	const start = css.indexOf(guard);
	expect(start).toBeGreaterThan(-1);
	// Every ::-webkit-scrollbar rule sits inside that one media block.
	const first = css.indexOf("::-webkit-scrollbar");
	const last = css.lastIndexOf("::-webkit-scrollbar");
	const end = css.indexOf("\n}\n", last);
	expect(first).toBeGreaterThan(start);
	expect(end).toBeGreaterThan(last);
	const outside = css.slice(0, start) + css.slice(end);
	expect(outside).not.toContain("::-webkit-scrollbar");
});
