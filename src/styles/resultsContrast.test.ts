import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
	appearanceVars,
	contrast,
	DEFAULTS,
	type Mode,
	mix,
	surfaceFor,
} from "@/lib/appearance/theme";

const css = readFileSync(new URL("../app/App.css", import.meta.url), "utf8");

/** The share (0 to 1) of the first colour in a `color-mix` that follows `before`. */
function share(before: string): number {
	const at = css.indexOf(before);
	expect(at, before).toBeGreaterThan(-1);
	const found = /(\d+)%/.exec(css.slice(at + before.length, at + before.length + 80));
	return Number(found?.[1]) / 100;
}

const heat = [1, 2, 3].map((level) =>
	share(`--heat-${level}: color-mix(in srgb, var(--accent-text)`),
);
const track = share(".results-bar-track { position: relative; grid-column: 1 / -1; height: 12px;");
const range = share(".results-bar-range { position: absolute; top: 0; bottom: 0;");
/** The strongest tint a missed character's tile gets (`CharactersSection`). */
const MISS = 0.45;

/** The app's own cards, and a spread of picked ones with picked accents. */
const PICKS = [undefined, "#ffffff", "#000000", "#f4ecd8", "#141826", "#ff0000", "#00ff00"];

test("chart steps, bars and tile counts stay apart in both themes and with picked colours", () => {
	for (const mode of ["light", "dark"] as Mode[]) {
		for (const [i, picked] of PICKS.entries()) {
			const accent =
				picked === undefined ? undefined : PICKS[((i + 3) % (PICKS.length - 1)) + 1];
			const surfaces = { card: picked ?? DEFAULTS[mode].card };
			const vars = appearanceVars({ accent, light: surfaces, dark: surfaces })[mode];
			const card = surfaceFor(mode, surfaces.card);
			const strong = vars["--accent-text"];
			const text = DEFAULTS[mode].text;
			const label = `${mode} ${picked} ${accent}`;

			const steps = [card, ...heat.map((p) => mix(card, strong, p)), strong];
			for (let step = 1; step < steps.length; step++) {
				expect(
					contrast(steps[step], steps[step - 1]),
					`${label} heat ${step}`,
				).toBeGreaterThan(1.3);
			}
			const under = mix(card, text, track);
			const over = mix(under, strong, range);
			expect(contrast(strong, under), `${label} bar`).toBeGreaterThanOrEqual(3);
			expect(contrast(over, under), `${label} range`).toBeGreaterThan(1.35);
			expect(contrast(strong, over), `${label} bar in range`).toBeGreaterThan(1.8);
			const tile = mix(card, vars["--danger-text"], MISS);
			expect(contrast(text, tile), `${label} tile`).toBeGreaterThanOrEqual(4.5);
		}
	}
});

test("a character with too few answers is marked by its edge and muted text, not by fading", () => {
	expect(css).toContain(
		'.results-char[data-ranked="false"] { border-style: dashed; background: transparent; color: var(--muted-foreground); }',
	);
});
