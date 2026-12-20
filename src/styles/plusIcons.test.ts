import { expect, test } from "bun:test";
import css from "../app/App.css?raw";

test("the Plus page icons are the app's red in both themes, not the text colour", () => {
	const rule = css.split("\n").find((line) => line.startsWith(".plus-icon {")) ?? "";
	// --red-text becomes the light text colour in the dark theme, which made the icons look gray.
	expect(rule).toContain("color: var(--red);");
	expect(rule).not.toContain("--red-text");
});
