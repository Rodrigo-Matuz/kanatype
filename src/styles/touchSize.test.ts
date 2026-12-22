import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8").replace(/\r\n/g, "\n");
const block = css.slice(css.indexOf("/* Touch screens and narrow windows: every button"));

test("on touch and narrow screens every button is 44px and long labels wrap", () => {
	expect(block).toContain("@media (pointer: coarse), (max-width: 760px)");
	expect(block).toContain('[data-slot="button"] { min-height: 44px; }');
	expect(block).toContain("white-space: normal");
	expect(css).toContain(
		".settings-content { display: grid; grid-template-columns: minmax(0, 1fr);",
	);
	// The header once had a rule for a class it does not use, which hid the missing size.
	expect(css).not.toContain(".app-header .segmented-control");
});

test("A- and A+ keep their size beside a long tagline, and the speed switch is a full target", () => {
	// Squeezed, the group spilled over the edge of the card on a phone held sideways.
	expect(css).toContain(".practice-card-top .card-size { flex: none;");
	expect(css).toContain(".speed-track .setting-switch { min-height: 44px;");
});

test("on a phone the Cards page puts the cards first: quiet link, no introduction once used", () => {
	expect(css).toContain(".friendly .cards-main .start-action-sub { display: none; }");
	expect(css).toContain(
		".cards-main[data-has-cards] .settings-intro :is(.eyebrow, p) { display: none; }",
	);
});

test("the practice choices share one wrapping box, and the switch thumb follows the corners", () => {
	expect(css).toContain(".kana-mode-controls, .answer-mode-controls { display: contents; }");
	expect(css).toContain("border-radius: max(0px, calc(var(--corner) - 3px));");
});

test("a filled button has no hairline of page inside its rounded corners", () => {
	expect(css).toContain('[data-slot="button"] { background-clip: border-box; }');
});

test("the track speed (i) stays inside its box, and reset appearance keeps an edge", () => {
	expect(css).toContain(".speed-track .info-button { flex: none; align-self: stretch;");
	expect(css).toContain(
		".appearance-reset button:not(:hover, :focus-visible, :active) { border-color: var(--border); }",
	);
});
