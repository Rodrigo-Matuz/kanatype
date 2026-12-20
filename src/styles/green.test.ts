import { expect, test } from "bun:test";
import css from "../app/App.css?raw";

const channel = (value: number) => {
	const c = value / 255;
	return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};
const luminance = (hex: string) => {
	const [r, g, b] = [1, 3, 5].map((i) => channel(Number.parseInt(hex.slice(i, i + 2), 16)));
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
	const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
	return (hi + 0.05) / (lo + 0.05);
};
const token = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))?.[1] ?? "";

test("the one green is #15803D, and what sits on a green fill is white", () => {
	expect(token("green")).toBe("#15803d");
	expect(token("green-foreground")).toBe("#ffffff");
	// White on that green passes WCAG AA for normal text.
	expect(contrast(token("green-foreground"), token("green"))).toBeGreaterThan(4.5);
	const correct =
		css.split("\n").find((line) => line.startsWith(".choice-option.choice-correct {")) ?? "";
	expect(correct).toContain("background: var(--green)");
	expect(correct).toContain("color: var(--green-foreground)");
});

test("no other green is left: charts, borders and the scrollbar use the token", () => {
	expect(css).not.toContain("145.213");
	expect(css).not.toMatch(/oklch\([^)]*\s14[0-9](\.\d+)?\)/);
	expect(css).toContain("--chart-1: var(--green);");
});
