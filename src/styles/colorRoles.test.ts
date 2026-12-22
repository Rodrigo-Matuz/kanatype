import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");

// What a theme would override. Everything after the token blocks must go through these.
const roles = [
	"accent-fill",
	"accent-text",
	"accent-on-fill",
	"danger-fill",
	"danger-text",
	"brand",
];
const rules = css.slice(css.indexOf("\n@theme inline"));

test("every colour role is defined", () => {
	for (const role of roles) expect(css).toContain(`--${role}: `);
});

test("no rule uses the red directly, only a role", () => {
	expect(rules.match(/var\(--red(-text)?\)/g) ?? []).toEqual([]);
});

test("errors do not follow the accent; the logo does", () => {
	expect(css).toContain("--brand: var(--accent-fill);");
	for (const role of ["danger-fill", "danger-text"]) {
		expect(css).not.toMatch(new RegExp(`--${role}: var\\(--accent`));
	}
	expect(css).toContain("--destructive: var(--danger-fill);");
});
