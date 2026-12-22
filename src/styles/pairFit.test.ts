import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");

test("a paired prompt keeps each half on one line and never outgrows its card", () => {
	// The card is the size container the cap is measured against.
	expect(css).toMatch(/^\.character-display \{ container-type: inline-size;/m);
	// Four full-width glyphs, the dot and the gaps must fit: the size is capped by the card's width.
	expect(css).toContain("--pair-fit: calc((100cqi - 64px) / 4.1);");
	expect(css).toContain(
		".pair-glyph { font-size: min(calc(var(--pair-size) * var(--practice-scale, 1)), var(--pair-fit)); line-height: 1.12; white-space: nowrap; }",
	);
	// The dot sits at the middle of the glyph whatever size was chosen.
	for (const rule of css.match(/^.*\.pair-dot \{[^}]*margin-top[^}]*\}/gm) ?? []) {
		expect(rule).toContain(
			"min(calc(var(--pair-size) * var(--practice-scale, 1)), var(--pair-fit))",
		);
	}
});

test("every practice size rule follows the chosen size and still fits the card", () => {
	const sized = css
		.split("\n")
		.filter((line) => line.includes(".character-glyph {") && line.includes("font-size:"))
		// With the keyboard open the prompt fills the visible area instead.
		.filter((line) => !line.includes("[data-keyboard]"));
	expect(sized.length).toBe(5);
	for (const line of sized) {
		expect(line).toContain("* var(--practice-scale, 1)), var(--glyph-fit));");
	}
});
