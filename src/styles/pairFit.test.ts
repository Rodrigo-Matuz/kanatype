import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");

test("a paired prompt keeps each half on one line and never outgrows its card", () => {
	// The card is the size container the cap is measured against.
	expect(css).toMatch(/^\.character-display \{ container-type: inline-size;/m);
	// Four full-width glyphs, the dot and the gaps must fit: the size is capped by the card's width.
	expect(css).toContain("--pair-fit: calc((100cqi - 64px) / 4.1);");
	expect(css).toContain(
		".pair-glyph { font-size: min(var(--pair-size), var(--pair-fit)); line-height: 1.12; white-space: nowrap; }",
	);
	// The dot sits at the middle of the glyph whatever size was chosen.
	for (const rule of css.match(/^.*\.pair-dot \{[^}]*margin-top[^}]*\}/gm) ?? []) {
		expect(rule).toContain("min(var(--pair-size), var(--pair-fit))");
	}
});
