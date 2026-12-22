import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");

test("headings and bold words take the accent, and nothing sets them back to the text colour", () => {
	expect(css).toContain(
		":is(main, .dialog-card) :is(h1, h2, h3, h4, strong):not(:is(button, a, .review-front) *, .review-front),",
	);
	const overrides = [...css.matchAll(/([^{}\n]*(?:\bstrong\b|\bh[1-4]\b)[^{}\n]*)\{([^}]*)\}/g)]
		.filter(([, , body]) =>
			/(?<![-\w])color: var\(--(foreground|muted-foreground)\)/.test(body),
		)
		.map(([, selector]) => selector.trim());
	expect(overrides).toEqual([]);
});
