import type { JapaneseItem } from "@/types";

/** The glyphs a prompt shows: one for a kana or kanji, hiragana then katakana for a pair. */
export function promptGlyphs(item: JapaneseItem): string[] {
	if (item.type === "kanji") return [item.kanji];
	if (item.type === "pair") return [item.hiragana, item.katakana];
	return [item.kana];
}

/** The prompt as one string ("あ ア" for a pair), for keys and accessible names. */
export const promptText = (item: JapaneseItem): string => promptGlyphs(item).join(" ");
