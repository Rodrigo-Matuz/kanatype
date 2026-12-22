import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const root = new URL("../../", import.meta.url);
const boot = readFileSync(new URL("public/theme-boot.js", root), "utf8");
const html = readFileSync(new URL("index.html", root), "utf8");

/** Runs the boot script against a fake page and says which classes it set. */
function run(stored: string | null, deviceDark: boolean) {
	const classes: string[] = [];
	const style: Record<string, string> = {};
	new Function("localStorage", "window", "document", boot)(
		{ getItem: () => stored },
		{ matchMedia: () => ({ matches: deviceDark }) },
		{ documentElement: { classList: { add: (name: string) => classes.push(name) }, style } },
	);
	return [classes[0], style.colorScheme];
}

test("the theme is set in the head, before the app, from a same-origin file", () => {
	expect(html.indexOf("/theme-boot.js")).toBeLessThan(html.indexOf("</head>"));
});

test("the stored choice wins, and system follows the device", () => {
	expect(run("dark", false)).toEqual(["dark", "dark"]);
	expect(run("light", true)).toEqual(["light", "light"]);
	expect(run(null, true)).toEqual(["dark", "dark"]);
	expect(run("system", false)).toEqual(["light", "light"]);
});
