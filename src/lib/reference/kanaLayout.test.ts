import { expect, test } from "bun:test";
import { getDataByTypes } from "@/data";
import { promptText } from "@/lib/prompt";
import type { KanaItem } from "@/types";
import { KANA_COLUMNS, kanaRows } from "./kanaLayout";

const hiragana = getDataByTypes(["hiragana"]) as KanaItem[];
const katakana = getDataByTypes(["katakana"]) as KanaItem[];

function glyphRows(rows: ReturnType<typeof kanaRows>) {
	return rows.map((row) => row.map((cell) => (cell ? promptText(cell) : "_")).join(" "));
}

test("every character appears exactly once, in both scripts", () => {
	for (const [items, script] of [
		[hiragana, "hiragana"],
		[katakana, "katakana"],
	] as const) {
		const placed = kanaRows(items, script).flat().filter(Boolean) as KanaItem[];
		expect(placed.length).toBe(items.length);
		expect(new Set(placed.map(promptText)).size).toBe(items.length);
	}
});

test("every row has five cells, so columns line up", () => {
	for (const rows of [kanaRows(hiragana, "hiragana"), kanaRows(katakana, "katakana")])
		for (const row of rows) expect(row.length).toBe(KANA_COLUMNS);
});

test("one consonant stays on one line, and gaps keep the columns of ya yu yo and wa wo n", () => {
	const rows = glyphRows(kanaRows(hiragana, "hiragana"));
	expect(rows).toContain("た ち つ て と");
	expect(rows).toContain("や _ ゆ _ よ");
	expect(rows).toContain("ゃ ゅ ょ っ _");
	expect(rows).toContain("わ _ を _ ん");
	expect(rows).toContain("きゃ _ きゅ _ きょ");
	expect(rows.indexOf("や _ ゆ _ よ") + 1).toBe(rows.indexOf("ゃ ゅ ょ っ _"));
});

test("katakana follows the same table, with its small vowels under the vowels", () => {
	const rows = glyphRows(kanaRows(katakana, "katakana"));
	expect(rows[0]).toBe("ア イ ウ エ オ");
	expect(rows[1]).toBe("ァ ィ ゥ ェ ォ");
	expect(rows).toContain("ヤ _ ユ _ ヨ");
	expect(rows).toContain("ワ _ ヲ _ ン");
});

test("a filtered subset still places each character once and never invents one", () => {
	const subset = hiragana.filter((item) => ["ya", "yu", "yo", "n"].includes(item.romaji));
	const placed = kanaRows(subset, "hiragana").flat().filter(Boolean);
	expect(placed.length).toBe(4);
});
