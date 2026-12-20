import { expect, test } from "bun:test";
import css from "../app/App.css?raw";

test("a folder's Delete button is as tall as its folder row (at least 44 px)", () => {
	const rule =
		css.split("\n").find((line) => line.startsWith(".deck-line > .icon-action {")) ?? "";
	expect(rule).toContain("align-self: stretch;");
	expect(rule).toContain("min-height: 44px;");
});
