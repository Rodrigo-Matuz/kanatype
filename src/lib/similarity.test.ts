import { expect, test } from "bun:test";
import confusables from "@/data/confusables.json";
import { kanaLookalike, lookalikePeers, parseSyllable, soundSimilarity } from "./similarity";

test("look-alike groups are symmetric and only within a script", () => {
	for (const script of ["hiragana", "katakana"] as const) {
		for (const group of confusables[script]) {
			for (const a of group) {
				for (const b of group) {
					if (a !== b) {
						expect(lookalikePeers(a, script).has(b)).toBe(true);
						expect(lookalikePeers(b, script).has(a)).toBe(true);
					}
				}
			}
		}
	}
	expect(kanaLookalike("シ", "ツ", "hiragana")).toBe(false);
});

test("kana look-alikes compare shapes, ignoring voicing marks", () => {
	expect(kanaLookalike("ぬ", "め", "hiragana")).toBe(true);
	expect(kanaLookalike("きゃ", "ちゃ", "hiragana")).toBe(true);
	expect(kanaLookalike("ぎ", "さ", "hiragana")).toBe(true);
	expect(kanaLookalike("か", "が", "hiragana")).toBe(false);
	expect(kanaLookalike("か", "き", "hiragana")).toBe(false);
	expect(kanaLookalike("シ", "ツ", "katakana")).toBe(true);
	expect(kanaLookalike("きゃ", "き", "hiragana")).toBe(false);
});

test("sound similarity ranks voicing pairs, rows and vowels", () => {
	expect(soundSimilarity("ka", "ga")).toBe(0.8);
	expect(soundSimilarity("ha", "pa")).toBe(0.8);
	expect(soundSimilarity("ka", "ki")).toBe(0.6);
	expect(soundSimilarity("shi", "su")).toBe(0.6);
	expect(soundSimilarity("chi", "tsu")).toBe(0.6);
	expect(soundSimilarity("kyo", "ki")).toBe(0.6);
	expect(soundSimilarity("ka", "sa")).toBe(0.4);
	expect(soundSimilarity("ka", "gi")).toBe(0.3);
	expect(soundSimilarity("ka", "mi")).toBe(0);
	expect(soundSimilarity("small tsu", "tsu")).toBe(0);
	expect(soundSimilarity("ka", "ka")).toBe(0);
	expect(parseSyllable("n")).toEqual({ row: "n", voiced: false, yoon: false, vowel: "" });
	expect(parseSyllable("ja")).toEqual({ row: "s", voiced: true, yoon: true, vowel: "a" });
});
