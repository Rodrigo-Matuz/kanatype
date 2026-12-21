import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");
const ROW = ".setting:not([data-stacked]):has(> .setting-control > .setting-switch)";

test("on a phone a row with a switch keeps the switch on the title's line and the description under the title", () => {
	const start = css.indexOf("@media (max-width: 760px), (pointer: coarse) {\n  .settings-main");
	expect(start).toBeGreaterThan(-1);
	const block = css.slice(start, css.indexOf("\n}\n", start));
	expect(block).toContain(
		`${ROW} { display: grid; grid-template-columns: 20px minmax(0, 1fr) auto;`,
	);
	// The copy dissolves into the grid so the title and the switch share row 1...
	expect(block).toContain(`${ROW} > .setting-copy { display: contents; }`);
	expect(block).toContain(`${ROW} > .setting-control { grid-column: 3; grid-row: 1;`);
	// ...and the description (then the opened (i) panel) take the rows below, from the title's column.
	expect(block).toContain(`${ROW} .setting-description { grid-row: 2;`);
	expect(block).toContain(`${ROW} .info-panel { grid-row: 3; }`);
	// A stacked row (a block of its own) keeps its column layout.
	expect(ROW).toContain(":not([data-stacked])");
});
