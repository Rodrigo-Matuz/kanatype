import { expect, test } from "bun:test";
import { decodeAs, decodeText, japaneseScore, MAX_FILE_BYTES } from "./decode";

const bytes = (...values: number[]) => new Uint8Array(values);
const utf8 = (text: string) => new TextEncoder().encode(text);

// "こんにちは" and "日本語" written by real encoders.
const SJIS_HIRAGANA = bytes(0x82, 0xb1, 0x82, 0xf1, 0x82, 0xc9, 0x82, 0xbf, 0x82, 0xcd);
const EUC_HIRAGANA = bytes(0xa4, 0xb3, 0xa4, 0xf3, 0xa4, 0xcb, 0xa4, 0xc1, 0xa4, 0xcf);
const SJIS_KANJI = bytes(0x93, 0xfa, 0x96, 0x7b, 0x8c, 0xea);
const EUC_KANJI = bytes(0xc6, 0xfc, 0xcb, 0xdc, 0xb8, 0xec);

test("UTF-8 is read as it is, with or without a byte order mark", () => {
	expect(decodeText(utf8("こんにちは\nworld"))).toEqual({
		ok: true,
		text: "こんにちは\nworld",
		encoding: "utf-8",
		bytes: 21,
	});
	const withBom = new Uint8Array([0xef, 0xbb, 0xbf, ...utf8("こんにちは")]);
	expect(decodeText(withBom)).toMatchObject({ ok: true, text: "こんにちは", encoding: "utf-8" });
});

test("UTF-16 is recognised by its byte order mark, little and big endian", () => {
	const le = new Uint8Array([0xff, 0xfe, 0x53, 0x30, 0x93, 0x30]); // こん
	const be = new Uint8Array([0xfe, 0xff, 0x30, 0x53, 0x30, 0x93]);
	expect(decodeText(le)).toMatchObject({ ok: true, text: "こん", encoding: "utf-16le" });
	expect(decodeText(be)).toMatchObject({ ok: true, text: "こん", encoding: "utf-16be" });
});

test("Shift_JIS is detected", () => {
	expect(decodeText(SJIS_HIRAGANA)).toMatchObject({
		ok: true,
		text: "こんにちは",
		encoding: "shift_jis",
	});
	expect(decodeText(SJIS_KANJI)).toMatchObject({
		ok: true,
		text: "日本語",
		encoding: "shift_jis",
	});
});

test("EUC-JP is detected even though its bytes are also valid Shift_JIS half-width katakana", () => {
	expect(decodeText(EUC_HIRAGANA)).toMatchObject({
		ok: true,
		text: "こんにちは",
		encoding: "euc-jp",
	});
	expect(decodeText(EUC_KANJI)).toMatchObject({ ok: true, text: "日本語", encoding: "euc-jp" });
});

test("ASCII mixed with Shift_JIS keeps both", () => {
	const mixed = new Uint8Array([...utf8("Hi "), ...SJIS_KANJI, ...utf8("!\r\n")]);
	expect(decodeText(mixed)).toMatchObject({
		ok: true,
		text: "Hi 日本語!",
		encoding: "shift_jis",
	});
});

test("the scoring prefers real Japanese over what a wrong guess produces", () => {
	expect(japaneseScore("こんにちは")).toBeGreaterThan(japaneseScore("､ｳ､ｳ､ｳ"));
	expect(japaneseScore("日本語")).toBeGreaterThan(0);
});

test("empty, oversized, blank and binary files are refused with a reason", () => {
	expect(decodeText(new Uint8Array())).toEqual({ ok: false, reason: "empty", bytes: 0 });
	expect(decodeText(new Uint8Array(MAX_FILE_BYTES + 1))).toMatchObject({
		ok: false,
		reason: "too-large",
	});
	expect(decodeText(utf8("  \r\n\t "))).toMatchObject({ ok: false, reason: "blank" });
	const png = bytes(
		0x89,
		0x50,
		0x4e,
		0x47,
		0x0d,
		0x0a,
		0x1a,
		0x0a,
		0x00,
		0x00,
		0x00,
		0x0d,
		0x49,
		0x48,
		0x44,
		0x52,
	);
	expect(decodeText(png)).toMatchObject({ ok: false, reason: "binary" });
	expect(decodeText(utf8("abc\u0001\u0002\u0003\u0004\u0005def"))).toMatchObject({
		ok: false,
		reason: "binary",
	});
});

test("a file that is no known encoding asks to be chosen, and the choice decodes it", () => {
	const latin1 = bytes(0x63, 0x61, 0x66, 0xe9); // café
	const result = decodeText(latin1);
	expect(result).toMatchObject({ ok: false, reason: "undecodable" });
	expect(decodeAs(latin1, "windows-1252")).toMatchObject({
		ok: true,
		text: "café",
		encoding: "windows-1252",
	});
	expect(decodeAs(SJIS_HIRAGANA, "shift_jis")).toMatchObject({ ok: true, text: "こんにちは" });
	// A wrong choice still gives text (with replacement marks), it is up to the learner to look.
	expect(decodeAs(SJIS_HIRAGANA, "utf-8")).toMatchObject({ ok: true });
});

test("the result is cleaned like pasted text", () => {
	expect(decodeText(utf8("\uFEFFone\r\ntwo   \r\n\r\n\r\n\r\nthree"))).toMatchObject({
		text: "one\ntwo\n\nthree",
	});
});

test("a two megabyte file decodes quickly", () => {
	const text = "吾輩は猫である。\n".repeat(60_000);
	const data = utf8(text);
	expect(data.length).toBeLessThanOrEqual(MAX_FILE_BYTES);
	const started = performance.now();
	expect(decodeText(data)).toMatchObject({ ok: true, encoding: "utf-8" });
	expect(performance.now() - started).toBeLessThan(2000);
});
