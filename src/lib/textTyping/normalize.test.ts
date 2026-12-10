import { expect, test } from "bun:test";
import { normalizeText, normalizeTyped } from "./normalize";

test("line breaks become \n, a leading BOM and zero-width spaces go, tabs become a space", () => {
	expect(normalizeText("\uFEFFone\r\ntwo\rthree\u2028four")).toBe("one\ntwo\nthree\nfour");
	expect(normalizeText("a\u200Bb\tc")).toBe("ab c");
});

test("accents are composed so they compare equal to the single character", () => {
	expect(normalizeText("e\u0301")).toBe("\u00e9");
	// The Japanese voicing mark joins its kana: か + ゛ becomes が.
	expect(normalizeText("\u304b\u3099")).toBe("\u304c");
});

test("trailing spaces go, three or more breaks become one blank line, ends are trimmed", () => {
	expect(normalizeText("\n\nHello   \nWorld \n\n\n\n\nEnd\n\n")).toBe("Hello\nWorld\n\nEnd");
});

test("full-width characters, Japanese punctuation and ideographic spaces are kept", () => {
	const text = "ＡＢＣ　１２３\u3000「こんにちは」、世界。";
	expect(normalizeText(text)).toBe(text);
});

test("control characters are dropped, the joiner in emoji sequences stays", () => {
	expect(normalizeText("a\u0000b\u0007c\u007Fd")).toBe("abcd");
	expect(normalizeText("👨\u200D👩\u200D👧")).toBe("👨\u200D👩\u200D👧");
});

test("empty and whitespace-only text become empty", () => {
	expect(normalizeText("")).toBe("");
	expect(normalizeText("  \n\t \r\n ")).toBe("");
	expect(normalizeText("\uFEFF")).toBe("");
});

test("a two megabyte text is cleaned quickly", () => {
	const text = "吾輩は猫である。名前はまだ無い。\r\n".repeat(80_000);
	const started = performance.now();
	const clean = normalizeText(text);
	expect(clean.length).toBeGreaterThan(1_000_000);
	expect(clean.includes("\r")).toBe(false);
	expect(performance.now() - started).toBeLessThan(2000);
});

test("a typed answer is composed and its line breaks unified, nothing else is changed", () => {
	expect(normalizeTyped("e\u0301\r\n ")).toBe("\u00e9\n ");
	expect(normalizeTyped("a\tb")).toBe("a\tb");
});
