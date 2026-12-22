import { expect, test } from "bun:test";
import { existsSync, readFileSync } from "node:fs";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");
const file = (path: string) => new URL(`../../${path}`, import.meta.url);

test("the app's font ships with it, with its licence, and is asked for first", () => {
	expect(css).toContain('url("../assets/fonts/noto-sans-jp-latin.woff2")');
	expect(css).toContain('--font-sans: "KanaType Noto"');
	expect(css).toContain("--friendly-font: var(--font-sans);");
	expect(css).not.toContain("JetBrains");
	expect(existsSync(file("src/assets/fonts/noto-sans-jp-latin.woff2"))).toBe(true);
	expect(readFileSync(file("public/licences/NotoSansJP-OFL.txt"), "utf8")).toContain(
		"SIL Open Font License",
	);
});
