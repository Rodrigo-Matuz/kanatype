import { promptText } from "@/lib/prompt";
import type { KanaItem } from "@/types";

/** How many cells a row of the reference table has. */
export const KANA_COLUMNS = 5;

/** A character, or an empty cell that keeps its column free. */
export type KanaCell = KanaItem | null;

const GAP = "_";

/**
 * The table in hiragana: one line per consonant, so a learner always knows which line to look in.
 * Rows that have fewer than five characters keep their column (ya yu yo sit in columns 1, 3, 5),
 * "_" is an empty cell. Katakana is the same table, character by character.
 */
const ROWS: readonly (readonly string[])[] = [
	["あ", "い", "う", "え", "お"],
	["か", "き", "く", "け", "こ"],
	["さ", "し", "す", "せ", "そ"],
	["た", "ち", "つ", "て", "と"],
	["な", "に", "ぬ", "ね", "の"],
	["は", "ひ", "ふ", "へ", "ほ"],
	["ま", "み", "む", "め", "も"],
	["や", GAP, "ゆ", GAP, "よ"],
	["ゃ", "ゅ", "ょ", "っ", GAP],
	["ら", "り", "る", "れ", "ろ"],
	["わ", GAP, "を", GAP, "ん"],
	["が", "ぎ", "ぐ", "げ", "ご"],
	["ざ", "じ", "ず", "ぜ", "ぞ"],
	["だ", "ぢ", "づ", "で", "ど"],
	["ば", "び", "ぶ", "べ", "ぼ"],
	["ぱ", "ぴ", "ぷ", "ぺ", "ぽ"],
	["きゃ", GAP, "きゅ", GAP, "きょ"],
	["しゃ", GAP, "しゅ", GAP, "しょ"],
	["ちゃ", GAP, "ちゅ", GAP, "ちょ"],
	["にゃ", GAP, "にゅ", GAP, "にょ"],
	["ひゃ", GAP, "ひゅ", GAP, "ひょ"],
	["みゃ", GAP, "みゅ", GAP, "みょ"],
	["りゃ", GAP, "りゅ", GAP, "りょ"],
	["ぎゃ", GAP, "ぎゅ", GAP, "ぎょ"],
	["じゃ", GAP, "じゅ", GAP, "じょ"],
	["びゃ", GAP, "びゅ", GAP, "びょ"],
	["ぴゃ", GAP, "ぴゅ", GAP, "ぴょ"],
];

/** Katakana only: the small vowels used for foreign sounds (ファ, ティ), right under the vowels. */
const KATAKANA_SMALL_VOWELS = ["ァ", "ィ", "ゥ", "ェ", "ォ"];

function toKatakana(hiragana: string): string {
	return [...hiragana]
		.map((char) =>
			char >= "ぁ" && char <= "ゖ" ? String.fromCharCode(char.charCodeAt(0) + 0x60) : char,
		)
		.join("");
}

/**
 * The items laid out in the table. Anything the table has no place for (new data, a character in
 * only one script) is not dropped: it follows in rows of five, so every item appears exactly once.
 */
export function kanaRows(
	items: readonly KanaItem[],
	script: "hiragana" | "katakana",
): KanaCell[][] {
	const byGlyph = new Map(items.map((item) => [promptText(item), item]));
	const used = new Set<string>();
	const take = (glyph: string): KanaCell => {
		if (glyph === GAP) return null;
		const item = byGlyph.get(glyph);
		if (!item) return null;
		used.add(glyph);
		return item;
	};

	const rows: KanaCell[][] = [];
	for (const [index, row] of ROWS.entries()) {
		const glyphs = script === "katakana" ? row.map(toKatakana) : [...row];
		const cells = glyphs.map(take);
		if (cells.some(Boolean)) rows.push(cells);
		if (index === 0 && script === "katakana") {
			const small = KATAKANA_SMALL_VOWELS.map(take);
			if (small.some(Boolean)) rows.push(small);
		}
	}

	const rest = items.filter((item) => !used.has(promptText(item)));
	for (let start = 0; start < rest.length; start += KANA_COLUMNS) {
		const chunk: KanaCell[] = rest.slice(start, start + KANA_COLUMNS);
		while (chunk.length < KANA_COLUMNS) chunk.push(null);
		rows.push(chunk);
	}
	return rows;
}
