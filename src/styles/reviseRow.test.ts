import { expect, test } from "bun:test";
import css from "../app/App.css?raw";

test("the folder list and Start revising are one height", () => {
	const rule =
		css.split("\n").find((line) => line.startsWith(".revise-row .folder-select select")) ?? "";
	expect(rule).toContain(".revise-row .revise-start");
	expect(rule).toContain("height: 48px;");
	expect(rule).toContain("min-height: 48px;");
});

test("on a phone the three Cards modes share one row", () => {
	expect(css).toContain(
		".friendly .cards-modes .segmented-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); }",
	);
});
