import { expect, test } from "bun:test";
import { getDataByTypes } from "@/data";
import type { MeaningKanjiItem } from "@/types";
import { copyTextFor } from "./copyText";

const wan = {
	type: "kanji",
	question: "meaning",
	kanji: "万",
	jlptLevel: 5,
	meanings: ["ten thousand"],
	onReadings: ["マン", "バン"],
	kunReadings: ["よろず"],
} as unknown as MeaningKanjiItem;

test("off copies just the character", () => {
	expect(copyTextFor(wan, "万", ["ten thousand"], false)).toBe("万");
	expect(copyTextFor(getDataByTypes(["hiragana"])[0], "あ", undefined, false)).toBe("あ");
});

test("on copies level, kanji, kun then on readings and every meaning", () => {
	expect(copyTextFor(wan, "万", ["ten thousand", "many"], true)).toBe(
		"N5 万 よろず, マン, バン, ten thousand, many",
	);
});

test("a kanji with no known meaning or reading still copies cleanly", () => {
	const bare = { ...wan, onReadings: [], kunReadings: [] } as unknown as MeaningKanjiItem;
	expect(copyTextFor(bare, "万", undefined, true)).toBe("N5 万");
});

test("kana copy the glyph and its romaji", () => {
	expect(copyTextFor(getDataByTypes(["hiragana"])[0], "あ", undefined, true)).toBe("あ a");
});
