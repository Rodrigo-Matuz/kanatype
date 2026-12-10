import { expect, test } from "bun:test";
import hiragana from "@/data/hiragana.json";
import katakana from "@/data/katakana.json";
import { getPairs, kanaPairs, pairKana, toKatakana } from "./pairs";

test("every hiragana has a pair: 108 of them", () => {
	expect(kanaPairs).toHaveLength(hiragana.length);
	expect(kanaPairs).toHaveLength(108);
	expect(kanaPairs.map((pair) => pair.hiragana)).toEqual(hiragana.map((item) => item.kana));
});

test("the small katakana vowels have no hiragana and are left out", () => {
	const paired = new Set(kanaPairs.map((pair) => pair.katakana));
	const left = katakana.filter((item) => !paired.has(item.kana));
	expect(left.map((item) => item.kana)).toEqual(["ァ", "ィ", "ゥ", "ェ", "ォ"]);
	expect(katakana.length - left.length).toBe(kanaPairs.length);
});

test("pairs join by code point and agree on the reading", () => {
	const byHiragana = new Map(kanaPairs.map((pair) => [pair.hiragana, pair]));
	expect(byHiragana.get("あ")).toEqual({
		type: "pair",
		hiragana: "あ",
		katakana: "ア",
		romaji: "a",
	});
	expect(byHiragana.get("きゃ")).toEqual({
		type: "pair",
		hiragana: "きゃ",
		katakana: "キャ",
		romaji: "kya",
	});
	expect(byHiragana.get("っ")?.katakana).toBe("ッ");
	for (const pair of kanaPairs) {
		const reading = katakana.find((item) => item.kana === pair.katakana)?.romaji;
		expect(reading).toBe(pair.romaji);
		expect(toKatakana(pair.hiragana)).toBe(pair.katakana);
	}
});

test("じ and ぢ, ず and づ stay separate pairs that share a reading", () => {
	const ji = kanaPairs.filter((pair) => pair.romaji === "ji");
	expect(ji.map((pair) => [pair.hiragana, pair.katakana])).toEqual([
		["じ", "ジ"],
		["ぢ", "ヂ"],
	]);
	const zu = kanaPairs.filter((pair) => pair.romaji === "zu");
	expect(zu.map((pair) => pair.hiragana)).toEqual(["ず", "づ"]);
});

test("a pair needs both glyphs and the same reading", () => {
	const h = [
		{ kana: "あ", romaji: "a" },
		{ kana: "い", romaji: "i" },
		{ kana: "う", romaji: "u" },
	];
	const k = [
		{ kana: "ア", romaji: "a" },
		{ kana: "イ", romaji: "wrong" },
	];
	expect(pairKana(h, k).map((pair) => pair.hiragana)).toEqual(["あ"]);
	expect(pairKana([], k)).toEqual([]);
});

test("pairs are fresh copies and no glyph is shared between pairs", () => {
	const first = getPairs();
	first[0].romaji = "changed";
	expect(kanaPairs[0].romaji).toBe("a");
	expect(new Set(kanaPairs.map((pair) => pair.hiragana)).size).toBe(108);
	expect(new Set(kanaPairs.map((pair) => pair.katakana)).size).toBe(108);
});
