import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { hexToHsl, hslToHex } from "./hsl";
import {
	appearanceVars,
	contrast,
	DEFAULTS,
	type Mode,
	mix,
	normalizeHex,
	parseAppearance,
	previewVars,
	serializeAppearance,
	surfaceFor,
} from "./theme";

/** A spread of colours over the whole cube, black and white included. */
const COLOURS: string[] = [];
for (const r of ["00", "40", "80", "c0", "ff"]) {
	for (const g of ["00", "40", "80", "c0", "ff"]) {
		for (const b of ["00", "40", "80", "c0", "ff"]) COLOURS.push(`#${r}${g}${b}`);
	}
}

test("whatever is picked, text stays readable on the background and the cards", () => {
	for (const [i, colour] of COLOURS.entries()) {
		const other = COLOURS[(i * 37 + 11) % COLOURS.length];
		const accent = COLOURS[(i * 53 + 7) % COLOURS.length];
		const picks = { background: colour, card: other };
		const vars = appearanceVars({ accent, light: picks, dark: picks });
		for (const mode of ["light", "dark"] as Mode[]) {
			const v = vars[mode];
			const label = `${mode} ${colour} ${other} ${accent}`;
			for (const surface of [v["--background"], v["--card"]]) {
				expect(contrast(DEFAULTS[mode].text, surface), label).toBeGreaterThanOrEqual(7);
				for (const name of ["--muted-foreground", "--accent-text", "--danger-text"]) {
					expect(contrast(v[name], surface), `${label} ${name}`).toBeGreaterThanOrEqual(
						4.5,
					);
				}
				expect(contrast(v["--accent-fill"], surface), label).toBeGreaterThanOrEqual(1.8);
			}
			expect(
				contrast(v["--accent-on-fill"], v["--accent-fill"]),
				label,
			).toBeGreaterThanOrEqual(4.5);
		}
	}
});

test("nothing chosen sets nothing, and the app's own colours pass unchanged", () => {
	expect(appearanceVars({})).toEqual({ light: {}, dark: {} });
	for (const mode of ["light", "dark"] as Mode[]) {
		for (const part of ["background", "card"] as const) {
			expect(surfaceFor(mode, DEFAULTS[mode][part])).toBe(DEFAULTS[mode][part]);
		}
	}
});

test("a mode that was not coloured keeps the stylesheet's surfaces", () => {
	const vars = appearanceVars({ light: { background: "#f4ecd8" }, corners: "soft" });
	expect(vars.light["--background"]).toBe("#f4ecd8");
	expect(vars.dark).toEqual({ "--corner": "6px", "--radius": "6px" });
});

test("stored text is checked part by part, and an empty choice is not stored", () => {
	const raw = '{"accent":"#ABC","light":{"card":"red"},"dark":{"card":"#101010"},"corners":"x"}';
	expect(parseAppearance(raw)).toEqual({ accent: "#aabbcc", dark: { card: "#101010" } });
	expect(parseAppearance("nonsense")).toEqual({});
	expect(serializeAppearance({ light: { card: undefined } })).toBeNull();
	expect(normalizeHex("url(x)")).toBeNull();
});

test("hex survives the trip to the sliders and back", () => {
	for (const colour of COLOURS) {
		const back = hslToHex(hexToHsl(colour));
		// Whole-number sliders lose at most a shade or two.
		expect(contrast(back, colour), `${colour} ${back}`).toBeLessThan(1.1);
	}
	expect(mix("#000000", "#ffffff", 0.5)).toBe("#808080");
});

test("every box with a border follows the chosen corners", () => {
	const css = readFileSync(new URL("../../app/App.css", import.meta.url), "utf8");
	const square: string[] = [];
	for (const [, selector, body] of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
		if (selector.includes("window-controls")) continue;
		const boxed = /(?<![-\w])border:\s*[1-9]/.test(body);
		if (
			/border-radius:\s*0\s*[;}]/.test(`${body}}`) ||
			(boxed && !body.includes("border-radius"))
		) {
			square.push(selector.trim());
		}
	}
	expect(square).toEqual([]);
});

test("a preview has every colour of its mode, the chosen ones on top", () => {
	const vars = previewVars({ dark: { card: "#141826" } }, "dark");
	expect(vars["--card"]).toBe("#141826");
	expect(vars["--background"]).toBe(DEFAULTS.dark.background);
	expect(previewVars({}, "light")["--foreground"]).toBe(DEFAULTS.light.text);
});
