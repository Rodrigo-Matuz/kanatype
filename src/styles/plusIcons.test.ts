import { expect, test } from "bun:test";
import css from "../app/App.css?raw";

test("the Plus page icons are the app's red in both themes, not the text colour", () => {
	const rule = css.split("\n").find((line) => line.startsWith(".plus-icon {")) ?? "";
	// --red-text is red in both themes (a lighter one in dark, see darkTheme.test.ts).
	expect(rule).toContain("color: var(--accent-text);");
});
