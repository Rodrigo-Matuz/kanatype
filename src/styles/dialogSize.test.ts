import { expect, test } from "bun:test";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");
const portrait = css.slice(css.indexOf("@media (max-width: 760px) and (orientation: portrait) {"));

test("on a phone held upright every window has one height ceiling, the update window included", () => {
	expect(portrait).toContain(
		".dialog-card { max-height: min(70dvh, calc(100dvh - 24px - var(--safe-top) - var(--safe-bottom))); }",
	);
	// Its notes must not be capped to a smaller share, or the window stops short of the others.
	expect(portrait).toContain(".update-card-body { max-height: none; }");
	expect(portrait).toContain(
		".update-card-header button { flex: none; width: 44px; height: 44px;",
	);
});
