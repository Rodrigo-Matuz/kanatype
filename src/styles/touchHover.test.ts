import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");

test("the (i) button is only grey while the pointer is over it, and while it is pressed, never stuck after a tap", () => {
	// A bare :hover rule stays "on" after a tap on a touch screen until something else is tapped.
	expect(css).not.toMatch(/^\.info-button:hover \{/m);
	expect(css).toContain(
		"@media (hover: hover) { .info-button:hover { background: var(--muted); } }",
	);
	expect(css).toMatch(/^\.info-button:active \{ background: var\(--muted\); \}/m);
});
