import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const rule = (selector: string) =>
	css.split("\n").find((line) => line.startsWith(`${selector} {`)) ?? "";

test("focus and a verdict thicken the answer line, so they do not rest on colour", () => {
	for (const state of [":focus-within", ".answer-wrong", ".answer-correct"]) {
		expect(rule(`.answer-control${state}`)).toContain("box-shadow: 0 2px 0 ");
	}
	expect(rule(".answer-control")).not.toContain("box-shadow");
});

test("placeholders are the muted text colour at full strength", () => {
	expect(css).toContain(
		"input::placeholder, textarea::placeholder { color: var(--muted-foreground); opacity: 1; }",
	);
	expect(css.match(/::placeholder/g)).toHaveLength(2);
});
