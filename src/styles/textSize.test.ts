import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");

test("no text is set under 11px, so kana marks in readings stay readable", () => {
	const small = [...css.matchAll(/font-size:\s*([0-9.]+)px/g)].filter((m) => Number(m[1]) < 11);
	expect(small.map((m) => m[0])).toEqual([]);
});
