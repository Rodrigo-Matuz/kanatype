import hiragana from "@/data/hiragana.json";
import katakana from "@/data/katakana.json";
import type { KanaItem, KanaScript } from "@/types";

/** Kana practice items. Kanji come from the JLPT-aligned curriculum (`practice-pool.ts`). */
export const getDataByTypes = (types: readonly KanaScript[]): KanaItem[] => {
	const result: KanaItem[] = [];
	if (types.includes("hiragana")) {
		result.push(...hiragana.map((item) => ({ ...item, type: "hiragana" as const })));
	}
	if (types.includes("katakana")) {
		result.push(...katakana.map((item) => ({ ...item, type: "katakana" as const })));
	}
	return result;
};
