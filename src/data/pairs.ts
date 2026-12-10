import hiragana from "@/data/hiragana.json";
import katakana from "@/data/katakana.json";
import type { PairItem } from "@/types";

type Kana = { kana: string; romaji: string };

/** The katakana written like this hiragana (U+3041..U+3096 sit exactly 0x60 below U+30A1..U+30F6). */
export function toKatakana(hiraganaText: string): string {
	return [...hiraganaText]
		.map((char) => {
			const code = char.codePointAt(0) ?? 0;
			return code >= 0x3041 && code <= 0x3096 ? String.fromCodePoint(code + 0x60) : char;
		})
		.join("");
}

/**
 * Joins each hiragana with its katakana counterpart by code point, not by reading (じ and ぢ
 * share "ji", so a reading would join them wrongly). Hiragana without a katakana entry are left
 * out, as are katakana without a hiragana (the small vowels ァ ィ ゥ ェ ォ). The reading is the
 * hiragana's, and the two scripts must agree on it.
 */
export function pairKana(
	hiraganaItems: readonly Kana[],
	katakanaItems: readonly Kana[],
): PairItem[] {
	const katakanaByGlyph = new Map(katakanaItems.map((item) => [item.kana, item]));
	const pairs: PairItem[] = [];
	for (const item of hiraganaItems) {
		const counterpart = katakanaByGlyph.get(toKatakana(item.kana));
		if (!counterpart || counterpart.romaji !== item.romaji) continue;
		pairs.push({
			type: "pair",
			hiragana: item.kana,
			katakana: counterpart.kana,
			romaji: item.romaji,
		});
	}
	return pairs;
}

/** Every hiragana/katakana pair, in the hiragana order. */
export const kanaPairs: readonly PairItem[] = pairKana(hiragana, katakana);

/** Fresh copies, like the other pool builders (callers may not mutate shared items). */
export const getPairs = (): PairItem[] => kanaPairs.map((pair) => ({ ...pair }));
