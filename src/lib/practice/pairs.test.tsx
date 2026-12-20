import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import Display from "@/components/practice/Display";
import { getPairs, kanaPairs } from "@/data/pairs";
import { getPracticePool } from "@/data/practice-pool";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { answerOwners, promptKey } from "@/lib/adaptive/keys";
import { emptyProgress } from "@/lib/adaptive/model";
import { pickAdaptive } from "@/lib/adaptive/picker";
import { isCorrectAnswer } from "@/lib/jlpt/answers";
import { buildChoices, choiceLabel } from "@/lib/practice/choices";
import { promptText } from "@/lib/practice/prompt";
import type { PairItem } from "@/types";
import { questionKeyOf } from "./session";

const selection = { level: 5, scope: "through" } as const;
const pair = (hiragana: string): PairItem => {
	const found = getPairs().find((item) => item.hiragana === hiragana);
	if (!found) throw new Error(`Missing pair ${hiragana}`);
	return found;
};

/** Deterministic PRNG (mulberry32), as in choices.test.ts. */
function seeded(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let value = Math.imul(state ^ (state >>> 15), 1 | state);
		value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
}

test("the paired pool replaces the two kana lists, and only when both scripts are on", () => {
	const both = ["hiragana", "katakana"] as const;
	expect(getPracticePool([...both], selection, "en", "paired")).toHaveLength(108);
	expect(getPracticePool([...both], selection, "en", "mixed")).toHaveLength(108 + 113);
	expect(getPracticePool([...both], selection, "en")).toHaveLength(108 + 113);
	// One script on: there is nothing to pair, the mode changes nothing.
	expect(getPracticePool(["hiragana"], selection, "en", "paired")).toHaveLength(108);
	expect(getPracticePool(["katakana"], selection, "en", "paired")).toHaveLength(113);
	// Kanji stay alongside the pairs.
	const withKanji = getPracticePool(["hiragana", "katakana", "kanji"], selection, "en", "paired");
	expect(withKanji.filter((item) => item.type === "pair")).toHaveLength(108);
	expect(withKanji.some((item) => item.type === "kanji")).toBe(true);
	expect(withKanji.some((item) => item.type === "hiragana" || item.type === "katakana")).toBe(
		false,
	);
});

test("a pair has its own key, apart from either script", () => {
	expect(promptKey(pair("あ"))).toBe("pair:あ");
	expect(promptKey(pair("じ"))).not.toBe(promptKey(pair("ぢ")));
	expect(promptText(pair("あ"))).toBe("あ ア");
});

test("a pair accepts its reading, in any case, and nothing else", () => {
	expect(isCorrectAnswer("a", pair("あ"))).toBe(true);
	expect(isCorrectAnswer(" KYA ", pair("きゃ"))).toBe(true);
	expect(isCorrectAnswer("ka", pair("あ"))).toBe(false);
	expect(isCorrectAnswer("あ", pair("あ"))).toBe(false);
	expect(isCorrectAnswer("ji", pair("じ"))).toBe(true);
	expect(isCorrectAnswer("ji", pair("ぢ"))).toBe(true);
});

test("typing another pair's reading points at that pair as a contrast partner", () => {
	const pool = getPracticePool(["hiragana", "katakana"], selection, "en", "paired");
	expect(answerOwners("ji", pair("じ"), pool, "en")).toEqual(["pair:ぢ"]);
	expect(answerOwners("me", pair("ぬ"), pool, "en")).toEqual(["pair:め"]);
	expect(answerOwners("", pair("ぬ"), pool, "en")).toEqual([]);
});

test("choices for a pair hold one correct reading and never a second accepted one", () => {
	const pool = getPracticePool(["hiragana", "katakana"], selection, "en", "paired");
	for (const count of [4, 9] as const) {
		for (const item of kanaPairs) {
			const choices = buildChoices(item, pool, count, "en", {
				random: seeded(item.hiragana.codePointAt(0) ?? 1),
			});
			expect(choices).toHaveLength(count);
			expect(choices.filter((choice) => choice.correct)).toHaveLength(1);
			expect(choices.find((choice) => choice.correct)?.label).toBe(
				choiceLabel(item, "en") ?? "",
			);
			for (const choice of choices.filter((entry) => !entry.correct)) {
				expect(isCorrectAnswer(choice.label, item, "en")).toBe(false);
			}
			expect(new Set(choices.map((choice) => choice.label)).size).toBe(count);
		}
	}
});

test("small kana pairs are offered next to small kana, not next to ordinary ones", () => {
	const pool = getPracticePool(["hiragana", "katakana"], selection, "en", "paired");
	const small = new Set(
		kanaPairs.filter((item) => item.romaji.startsWith("small ")).map((item) => item.romaji),
	);
	for (let seed = 1; seed <= 20; seed++) {
		const choices = buildChoices(pair("ゃ"), pool, 4, "en", { random: seeded(seed) });
		expect(choices.every((choice) => small.has(choice.label))).toBe(true);
	}
});

test("a look-alike in either script is a tempting wrong option", () => {
	const pool = getPracticePool(["hiragana", "katakana"], selection, "en", "paired");
	// ぬ looks like め in hiragana, and ヌ like ス, ク and タ in katakana (voiced ones count too).
	const lookalikes = new Set(["me", "su", "ku", "ta", "gu", "zu", "da"]);
	let grids = 0;
	let meSeen = 0;
	for (let seed = 1; seed <= 100; seed++) {
		const labels = buildChoices(pair("ぬ"), pool, 4, "en", { random: seeded(seed) }).map(
			(c) => c.label,
		);
		if (labels.some((label) => lookalikes.has(label))) grids++;
		if (labels.includes("me")) meSeen++;
	}
	// Chance alone would put one of seven given labels in about 20% of grids.
	expect(grids).toBeGreaterThan(90);
	expect(meSeen).toBeGreaterThan(0);
});

test("the adaptive picker draws pairs and kanji together without repeating the last prompt", () => {
	const pool = getPracticePool(["hiragana", "katakana", "kanji"], selection, "en", "paired");
	const random = seeded(7);
	let previous = pickAdaptive(pool, emptyProgress(), null, 0, random).item;
	for (let index = 0; index < 60; index++) {
		const next = pickAdaptive(pool, emptyProgress(), previous, 0, random).item;
		expect(promptKey(next)).not.toBe(promptKey(previous));
		previous = next;
	}
});

test("the question key tells a pair from the same hiragana alone", () => {
	const hiragana = getPracticePool(["hiragana"], selection)[0];
	expect(questionKeyOf("en", pair("あ"), selection)).not.toBe(
		questionKeyOf("en", hiragana, selection),
	);
});

test("the pair display shows both glyphs with their script labels and a plural caption", () => {
	const html = renderToStaticMarkup(
		<LanguageProvider>
			<Display item={pair("きゃ")} />
		</LanguageProvider>,
	);
	expect(html).toContain("character-pair");
	expect(html).toContain("きゃ");
	expect(html).toContain("キャ");
	expect(html).toContain("Hiragana");
	expect(html).toContain("Katakana");
	expect(html).toContain("How are these read?");
	// A dot between the halves, hidden from screen readers, marks them as one pair.
	expect(html).toContain('class="pair-dot" aria-hidden="true"');
	expect(html.indexOf("pair-dot")).toBeGreaterThan(html.indexOf("きゃ"));
	expect(html.indexOf("pair-dot")).toBeLessThan(html.indexOf("キャ"));
	expect(html.indexOf("きゃ")).toBeLessThan(html.indexOf("キャ"));
});
