import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
// The colour picker shows colours themselves (the hue scale), which no theme may change.
const rules = css.slice(css.indexOf("\n@theme inline")).replace(/^\.color-slider.*$/gm, "");

test("rules take their colours from tokens, so a theme can reach all of them", () => {
	const literal = rules.match(/(#[0-9a-fA-F]{3,8}\b|\b(rgb|hsl|oklch)\(\d[^)]*\))/g) ?? [];
	// Shadows are black at some strength in every theme.
	expect(literal.filter((value) => !/^(rgb\(0 0 0|oklch\(0 0 0)/.test(value))).toEqual([]);
});
