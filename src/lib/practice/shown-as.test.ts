import { expect, test } from "bun:test";
import { getPairs } from "@/data/pairs";
import { getPracticePool } from "@/data/practice-pool";
import { shownAsOf } from "./session";

const selection = { level: 5, scope: "through" } as const;
const first = (
	scripts: ("hiragana" | "katakana" | "kanji")[],
	kanaMode: "mixed" | "paired",
	type: string,
) => {
	const item = getPracticePool(scripts, selection, "en", kanaMode).find(
		(entry) => entry.type === type,
	);
	if (!item) throw new Error(`no ${type}`);
	return item;
};

test("a single script alone is recorded as that script", () => {
	expect(
		shownAsOf({ current: first(["hiragana"], "mixed", "hiragana"), scripts: ["hiragana"] }),
	).toBe("hiragana");
	expect(
		shownAsOf({ current: first(["katakana"], "mixed", "katakana"), scripts: ["katakana"] }),
	).toBe("katakana");
});

test("a kana drawn while both scripts are on is recorded as mixed", () => {
	const scripts = ["hiragana", "katakana"] as ("hiragana" | "katakana")[];
	expect(shownAsOf({ current: first(scripts, "mixed", "katakana"), scripts })).toBe("mixed");
});

test("a pair and a kanji are recorded as themselves", () => {
	const scripts = ["hiragana", "katakana", "kanji"] as ("hiragana" | "katakana" | "kanji")[];
	expect(shownAsOf({ current: getPairs()[0], scripts })).toBe("pair");
	expect(shownAsOf({ current: first(scripts, "mixed", "kanji"), scripts })).toBe("kanji");
});
