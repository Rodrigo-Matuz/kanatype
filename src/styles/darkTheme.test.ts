import { expect, test } from "bun:test";
import { Glob } from "bun";
import rawCss from "../app/App.css?raw";

const css = rawCss.replace(/\r\n/g, "\n");
const dark = css.match(/^\.dark \{\n([\s\S]*?)\n\}/m)?.[1] ?? "";

/** An oklch token of the dark block as [lightness, chroma, hue]. */
function token(name: string): [number, number, number] {
	const found = dark.match(new RegExp(`--${name}: oklch\\(([\\d.]+) ([\\d.]+) ([\\d.]+)\\);`));
	if (!found) throw new Error(`--${name} is not an oklch colour in .dark`);
	return [Number(found[1]), Number(found[2]), Number(found[3])];
}

/** WCAG relative luminance of an oklch colour. */
function luminance([L, C, h]: [number, number, number]): number {
	const a = C * Math.cos((h * Math.PI) / 180);
	const b = C * Math.sin((h * Math.PI) / 180);
	const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
	const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
	const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
	const channels = [
		4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
		-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
		-0.0041960863 * l - 0.7034186147 * m + 1.6990601044 * s,
	].map((value) => Math.min(1, Math.max(0, value)));
	const [red = 0, green = 0, blue = 0] = channels;
	return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

function contrast(one: string, other: string): number {
	const [high = 0, low = 0] = [luminance(token(one)), luminance(token(other))].sort(
		(x, y) => y - x,
	);
	return (high + 0.05) / (low + 0.05);
}

test("the dark background is charcoal, about #151515, with neutral surfaces stepping up", () => {
	const [lightness, chroma] = token("background");
	expect(chroma).toBe(0);
	// For a grey, linear luminance is the lightness cubed; 21/255 in sRGB is 0.0075.
	expect(lightness ** 3).toBeCloseTo(0.0075, 3);
	const ramp = ["background", "card", "input", "muted", "secondary", "border"].map(
		(name) => token(name)[0],
	);
	expect(ramp).toEqual([...ramp].sort((x, y) => x - y));
});

test("text stays readable on every dark surface, and red text stays red", () => {
	expect(token("red-text")[1]).toBeGreaterThan(0.1);
	for (const surface of ["background", "card", "input", "muted", "secondary"]) {
		for (const text of ["foreground", "muted-foreground", "red-text"]) {
			expect(`${text} on ${surface}: ${contrast(text, surface) >= 4.5}`).toBe(
				`${text} on ${surface}: true`,
			);
		}
	}
});

test("red text and icons use the token that has a dark variant", () => {
	expect(css).not.toMatch(/(?<=[ ;{])color: var\(--(red|primary)\)/);
});

test("components colour text and icons with the readable red, never the fill", async () => {
	const fill = /\b(text|fill|stroke)-(primary|destructive)(?!-foreground)\b/g;
	const found: string[] = [];
	for await (const path of new Glob("**/*.tsx").scan({ cwd: "src" })) {
		const text = await Bun.file(`src/${path}`).text();
		for (const match of text.match(fill) ?? []) found.push(`${path}: ${match}`);
	}
	expect(found).toEqual([]);
});
