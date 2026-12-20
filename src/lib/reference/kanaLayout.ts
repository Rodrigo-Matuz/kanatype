import { promptText } from "@/lib/practice/prompt";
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

/**
 * Hiragana ぁ to ゖ in the text as the matching katakana; other characters are unchanged. Used to
 * get a katakana row from the hiragana table.
 */
function toKatakana(hiragana: string): string {
	return [...hiragana]
		.map((char) =>
			char >= "ぁ" && char <= "ゖ" ? String.fromCharCode(char.charCodeAt(0) + 0x60) : char,
		)
		.join("");
}

/** A row of the table with the identity used to pair rows on one line. */
type KeyedRow = { key: string; cells: KanaCell[] };

const SMALL_VOWELS_KEY = "small-vowels";

/**
 * Two rows per line when there is room. Pairs are chosen so that related rows share a line:
 * ya yu yo with the small ゃゅょっ, and the katakana small vowels beside wa wo n. A row missing from
 * the data is skipped; a row not listed here follows on a line of its own.
 */
const TWO_UP: readonly (readonly string[])[] = [
	["あ", "か"],
	["さ", "た"],
	["な", "は"],
	["ま", "ら"],
	["や", "ゃ"],
	["わ", SMALL_VOWELS_KEY],
	["が", "ざ"],
	["だ", "ば"],
	["ぱ"],
	["きゃ", "しゃ"],
	["ちゃ", "にゃ"],
	["ひゃ", "みゃ"],
	["りゃ", "ぎゃ"],
	["じゃ", "びゃ"],
	["ぴゃ"],
];

/**
 * The table rows for these items, each keyed so rows can be paired. Follows `ROWS` in order (for
 * katakana also the small vowels after the first row); a glyph with no item is an empty cell and a
 * row with no item at all is left out. Items the table has no place for follow in rows of
 * `KANA_COLUMNS`, padded with empty cells.
 */
function buildRows(items: readonly KanaItem[], script: "hiragana" | "katakana"): KeyedRow[] {
	const byGlyph = new Map(items.map((item) => [promptText(item), item]));
	const used = new Set<string>();
	const take = (glyph: string): KanaCell => {
		if (glyph === GAP) return null;
		const item = byGlyph.get(glyph);
		if (!item) return null;
		used.add(glyph);
		return item;
	};

	const rows: KeyedRow[] = [];
	for (const [index, row] of ROWS.entries()) {
		const glyphs = script === "katakana" ? row.map(toKatakana) : [...row];
		const cells = glyphs.map(take);
		if (cells.some(Boolean)) rows.push({ key: row[0], cells });
		if (index === 0 && script === "katakana") {
			const small = KATAKANA_SMALL_VOWELS.map(take);
			if (small.some(Boolean)) rows.push({ key: SMALL_VOWELS_KEY, cells: small });
		}
	}

	const rest = items.filter((item) => !used.has(promptText(item)));
	for (let start = 0; start < rest.length; start += KANA_COLUMNS) {
		const chunk: KanaCell[] = rest.slice(start, start + KANA_COLUMNS);
		while (chunk.length < KANA_COLUMNS) chunk.push(null);
		rows.push({ key: `rest-${start}`, cells: chunk });
	}
	return rows;
}

/**
 * The items laid out in the table, one row per consonant. Anything the table has no place for
 * (new data, a character in only one script) is not dropped: it follows in rows of five, so every
 * item appears exactly once.
 */
export function kanaRows(
	items: readonly KanaItem[],
	script: "hiragana" | "katakana",
): KanaCell[][] {
	return buildRows(items, script).map((row) => row.cells);
}

/** The table as lines of rows: one row per line, or (`perLine` 2) two related rows side by side. */
export function kanaLines(
	items: readonly KanaItem[],
	script: "hiragana" | "katakana",
	perLine: 1 | 2,
): KanaCell[][][] {
	const rows = buildRows(items, script);
	if (perLine === 1) return rows.map((row) => [row.cells]);
	const byKey = new Map(rows.map((row) => [row.key, row]));
	const placed = new Set<string>();
	const lines: KanaCell[][][] = [];
	for (const keys of TWO_UP) {
		const line = keys.flatMap((key) => {
			const row = byKey.get(key);
			if (!row) return [];
			placed.add(key);
			return [row.cells];
		});
		if (line.length) lines.push(line);
	}
	for (const row of rows) if (!placed.has(row.key)) lines.push([row.cells]);
	return lines;
}
