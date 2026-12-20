import { expect, test } from "bun:test";
import { getDataByTypes } from "@/data";
import { promptText } from "@/lib/practice/prompt";
import type { KanaItem } from "@/types";
import { KANA_COLUMNS, kanaLines, kanaRows } from "./kanaLayout";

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

test("two to a line pairs related rows and still places every character once", () => {
	for (const [items, script] of [
		[hiragana, "hiragana"],
		[katakana, "katakana"],
	] as const) {
		const lines = kanaLines(items, script, 2);
		for (const line of lines) expect(line.length).toBeLessThanOrEqual(2);
		const placed = lines.flat(2).filter(Boolean) as KanaItem[];
		expect(placed.length).toBe(items.length);
		expect(new Set(placed.map(promptText)).size).toBe(items.length);
	}
	const lines = kanaLines(hiragana, "hiragana", 2).map((line) => glyphRows(line));
	expect(lines[0]).toEqual(["あ い う え お", "か き く け こ"]);
	expect(lines).toContainEqual(["や _ ゆ _ よ", "ゃ ゅ ょ っ _"]);
});

test("one to a line is the table in order", () => {
	const lines = kanaLines(hiragana, "hiragana", 1);
	expect(lines.every((line) => line.length === 1)).toBe(true);
	expect(lines.map((line) => line[0])).toEqual(kanaRows(hiragana, "hiragana"));
});

test("katakana puts its small vowels beside wa wo n when two to a line", () => {
	const lines = kanaLines(katakana, "katakana", 2).map((line) => glyphRows(line));
	expect(lines).toContainEqual(["ワ _ ヲ _ ン", "ァ ィ ゥ ェ ォ"]);
});
