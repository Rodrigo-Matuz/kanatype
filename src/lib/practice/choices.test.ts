import { describe, expect, test } from "bun:test";
import { getDataByTypes } from "@/data";
import { curriculumKanji, getPracticePool } from "@/data/practice-pool";
import { isCorrectAnswer } from "@/lib/jlpt/answers";
import { normalizeMeaningAnswer } from "@/lib/practice/practice";
import type { JapaneseItem } from "@/types";
import { emptyProgress, newStats, recordResult } from "../adaptive/model";
import {
	buildChoices,
	type ChoiceOptions,
	choiceColumns,
	choiceLabel,
	defaultAnswerSettings,
	glossShape,
	parseAnswerSettings,
} from "./choices";

const T0 = Date.UTC(2026, 0, 1);

/** Deterministic PRNG (mulberry32) so failures reproduce; well mixed even for small seeds. */
function seeded(seed: number) {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let value = Math.imul(state ^ (state >>> 15), 1 | state);
		value ^= value + Math.imul(value ^ (value >>> 7), 61 | value);
		return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
	};
}

const hiragana = getDataByTypes(["hiragana"]);
const kana = (glyph: string) => {
	const item = hiragana.find(
		(candidate) => candidate.type === "hiragana" && candidate.kana === glyph,
	);
	if (!item) throw new Error(`Missing ${glyph}`);
	return item;
};
const kanji = (glyph: string) => {
	const item = curriculumKanji.find((candidate) => candidate.kanji === glyph);
	if (!item) throw new Error(`Missing ${glyph}`);
	return item;
};

function expectValidChoices(
	item: JapaneseItem,
	choices: ReturnType<typeof buildChoices>,
	count: number,
	language: "en" | "pt-BR" = "en",
) {
	expect(choices).toHaveLength(count);
	expect(choices.filter((choice) => choice.correct)).toHaveLength(1);
	const labels = choices.map((choice) => normalizeMeaningAnswer(choice.label));
	expect(new Set(labels).size).toBe(count);
	for (const choice of choices) {
		expect(isCorrectAnswer(choice.label, item, language)).toBe(choice.correct);
	}
}

describe("buildChoices", () => {
	test("offers 4 or 9 unique kana readings with exactly one accepted answer", () => {
		const pool = getPracticePool(["hiragana"], { level: 5, scope: "through" });
		for (const seed of [1, 2, 3, 4, 5]) {
			for (const count of [4, 9] as const) {
				const item = pool[seed * 7];
				expectValidChoices(
					item,
					buildChoices(item, pool, count, "en", { random: seeded(seed) }),
					count,
				);
			}
		}
	});

	test("never offers a homophone that the prompt would also accept", () => {
		const ji = kana("じ");
		const pool = getPracticePool(["hiragana"], { level: 5, scope: "through" });
		for (let seed = 0; seed < 40; seed++) {
			const choices = buildChoices(ji, pool, 9, "en", { random: seeded(seed) });
			expect(choices.filter((choice) => choice.label === "ji")).toHaveLength(1);
			expectValidChoices(ji, choices, 9);
		}
	});

	test("prefers distractors of the same script, and kanji from the active pool", () => {
		const pool = getPracticePool(["hiragana", "kanji"], {
			level: 5,
			scope: "through",
		});
		const hiraganaReadings = new Set(hiragana.map((item) => choiceLabel(item, "en")));
		const choices = buildChoices(kana("か"), pool, 9, "en", { random: seeded(9) });
		expect(choices.every((choice) => hiraganaReadings.has(choice.label))).toBe(true);

		const item = kanji("日");
		const meaningPool = getPracticePool(["kanji"], {
			level: 4,
			scope: "through",
		});
		const poolGlosses = new Set(
			meaningPool.flatMap((candidate) =>
				candidate.type === "kanji" ? [candidate.meanings[0]] : [],
			),
		);
		const meaningChoices = buildChoices(item, meaningPool, 9, "en", { random: seeded(3) });
		expectValidChoices(item, meaningChoices, 9);
		expect(meaningChoices.every((choice) => poolGlosses.has(choice.label))).toBe(true);
	});

	test("matches small kana with small kana so the format does not give the answer away", () => {
		const pool = getPracticePool(["hiragana"], { level: 5, scope: "through" });
		for (let seed = 0; seed < 20; seed++) {
			const small = buildChoices(kana("ゅ"), pool, 4, "en", { random: seeded(seed) });
			expect(small.every((choice) => choice.label.startsWith("small "))).toBe(true);
			const regular = buildChoices(kana("か"), pool, 9, "en", { random: seeded(seed) });
			expect(regular.some((choice) => choice.label.startsWith("small "))).toBe(false);
		}
		// Only four small hiragana exist: a 3×3 grid falls back to regular kana.
		expectValidChoices(
			kana("ゅ"),
			buildChoices(kana("ゅ"), pool, 9, "en", { random: seeded(1) }),
			9,
		);
	});

	test("uses localized glosses and fills a 3×3 grid from a one-item pool", () => {
		const item = kanji("人");
		const choices = buildChoices(item, [item], 9, "pt-BR", { random: seeded(11) });
		expectValidChoices(item, choices, 9, "pt-BR");
		expect(choices.find((choice) => choice.correct)?.label).toBe("pessoa");
	});

	test("places the correct answer in different positions", () => {
		const item = kana("あ");
		const pool = getPracticePool(["hiragana"], { level: 5, scope: "through" });
		const positions = new Set(
			Array.from({ length: 30 }, (_, seed) =>
				buildChoices(item, pool, 4, "en", { random: seeded(seed) }).findIndex(
					(choice) => choice.correct,
				),
			),
		);
		expect(positions.size).toBe(4);
	});

	test("returns no options when the prompt has no answer in this language", () => {
		const untranslated = kanji("藤");
		expect(buildChoices(untranslated, [untranslated], 4, "pt-BR")).toEqual([]);
	});
});

test("answer settings default to typing with a 2×2 grid and reject bad saved values", () => {
	expect(defaultAnswerSettings).toEqual({ style: "type", choices: 4, kanji: "meaning" });
	expect(parseAnswerSettings({ style: "choice", choices: 9 })).toEqual({
		style: "choice",
		choices: 9,
		kanji: "meaning",
	});
	expect(parseAnswerSettings({ style: "type", choices: 4, kanji: "katakana" }).kanji).toBe(
		"katakana",
	);
	expect(parseAnswerSettings({ style: "type", choices: 4, kanji: "klingon" }).kanji).toBe(
		"meaning",
	);
	expect(parseAnswerSettings({ style: "voice", choices: 16 })).toEqual(defaultAnswerSettings);
	expect(parseAnswerSettings("choice")).toEqual(defaultAnswerSettings);
	expect(choiceColumns(4)).toBe(2);
	expect(choiceColumns(9)).toBe(3);
});

describe("tempting distractors", () => {
	const pool = getPracticePool(["hiragana"], { level: 5, scope: "through" });
	const katakanaPool = getPracticePool(["katakana"], { level: 5, scope: "through" });
	const optionSets = (item: JapaneseItem, from: JapaneseItem[], options: ChoiceOptions, n = 60) =>
		Array.from({ length: n }, (_, seed) =>
			buildChoices(item, from, 4, "en", { ...options, random: seeded(seed + 1) }),
		);

	test("a look-alike glyph is offered: ぬ gets me, シ gets tsu", () => {
		const nu = optionSets(kana("ぬ"), pool, {});
		expect(nu.filter((set) => set.some((choice) => choice.label === "me")).length).toBe(
			nu.length,
		);
		const shi = katakanaPool.find((item) => item.type === "katakana" && item.kana === "シ");
		if (!shi) throw new Error("Missing シ");
		const sets = optionSets(shi, katakanaPool, {});
		const tsuOrN = sets.filter((set) =>
			set.some((choice) => choice.label === "tsu" || choice.label === "n"),
		);
		expect(tsuOrN.length).toBe(sets.length);
	});

	test("near sounds fill the medium slots, and option sets still vary", () => {
		const sets = optionSets(kana("か"), pool, {});
		const near = new Set(["ga", "ki", "ku", "ke", "ko", "kya", "kyu", "kyo"]);
		for (const set of sets) {
			expect(
				set.filter((choice) => !choice.correct && near.has(choice.label)).length,
			).toBeGreaterThanOrEqual(2);
		}
		const distinct = new Set(
			sets.map((set) =>
				set
					.map((choice) => choice.label)
					.sort()
					.join(),
			),
		);
		expect(distinct.size).toBeGreaterThan(15);
	});

	test("the learner's own past mistakes become distractors", () => {
		const progress = recordResult(emptyProgress(), {
			key: "hiragana:あ",
			format: "type",
			outcome: "correct",
			wrongAnswers: ["ya", "ya"],
			hinted: false,
			review: false,
			partners: [],
			at: T0,
		});
		const withHistory = optionSets(kana("あ"), pool, { progress, now: T0 });
		const fresh = optionSets(kana("あ"), pool, {});
		const count = (sets: ReturnType<typeof optionSets>) =>
			sets.filter((set) => set.some((choice) => choice.label === "ya")).length;
		expect(count(withHistory)).toBeGreaterThan(count(fresh) + 15);
	});

	test("leeches get mostly look-alikes; new prompts only one trap", () => {
		const leech = {
			...emptyProgress(),
			prompts: { "katakana:シ": { ...newStats(), lapses: 5 } },
		};
		const shi = katakanaPool.find((item) => item.type === "katakana" && item.kana === "シ");
		if (!shi) throw new Error("Missing シ");
		for (const set of optionSets(shi, katakanaPool, { progress: leech, now: T0 })) {
			const labels = set.map((choice) => choice.label);
			expect(labels).toContain("tsu");
			expect(labels).toContain("n");
		}
		const newcomer = optionSets(shi, katakanaPool, { progress: emptyProgress(), now: T0 });
		const both = newcomer.filter((set) => {
			const labels = set.map((choice) => choice.label);
			return labels.includes("tsu") && labels.includes("n");
		});
		expect(both.length).toBeLessThan(newcomer.length);
	});
});

describe("kanji look-alikes", () => {
	const all = getPracticePool(["kanji"], { level: 1, scope: "through" });
	const glossesOf = (glyphs: string[]) =>
		new Set(glyphs.map((glyph) => kanji(glyph).meanings[0]));

	test("a look-alike kanji's gloss is offered: 日 gets white, eye or moon", () => {
		const n5 = getPracticePool(["kanji"], { level: 4, scope: "through" });
		const traps = glossesOf(
			["白", "目", "月", "百", "旧"].filter((glyph) =>
				n5.some((item) => item.type === "kanji" && item.kanji === glyph),
			),
		);
		expect(traps.size).toBeGreaterThan(1);
		for (let seed = 1; seed <= 40; seed++) {
			const choices = buildChoices(kanji("日"), n5, 4, "en", { random: seeded(seed) });
			expectValidChoices(kanji("日"), choices, 4);
			expect(choices.some((choice) => traps.has(choice.label))).toBe(true);
		}
	});

	test("well-known kanji get mostly look-alikes in a 3×3 grid", () => {
		const progress = {
			...emptyProgress(),
			prompts: {
				"kanji-meaning:間": {
					...newStats(),
					recall: 0.95,
					recognize: 0.95,
					stability: 30,
					lastSeenAt: T0,
				},
			},
		};
		const traps = glossesOf(["問", "門", "開", "聞", "簡", "晶"]);
		for (let seed = 1; seed <= 20; seed++) {
			const choices = buildChoices(kanji("間"), all, 9, "en", {
				random: seeded(seed),
				progress,
				now: T0,
			});
			expectValidChoices(kanji("間"), choices, 9);
			expect(
				choices.filter((choice) => traps.has(choice.label)).length,
			).toBeGreaterThanOrEqual(3);
		}
	});

	test("gloss shape pairs Portuguese infinitives and similar lengths", () => {
		expect(glossShape("comer", "beber", "pt-BR")).toBe(1.4);
		expect(glossShape("comer", "casa", "pt-BR")).toBe(0.4);
		expect(glossShape("comer", "beber", "en")).toBe(0.4);
		expect(glossShape("day", "counter for days", "en")).toBe(0);
	});
});

describe("kanji options in the chosen reading script", () => {
	const pool = getPracticePool(["kanji"], { level: 5, scope: "through" });
	const sun = pool.find((item) => item.type === "kanji" && item.kanji === "日");
	if (!sun || sun.type !== "kanji") throw new Error("no 日");
	const HIRAGANA = /^[\u3041-\u3096ー]+$/;
	const KATAKANA = /^[\u30a1-\u30faー]+$/;
	const ROMAJI = /^[a-z']+$/;

	for (const [kanji, shape] of [
		["romaji", ROMAJI],
		["hiragana", HIRAGANA],
		["katakana", KATAKANA],
	] as const) {
		test(`${kanji}: every option is written in that script, one is a reading of the kanji`, () => {
			for (let seed = 1; seed <= 40; seed++) {
				const choices = buildChoices(sun, pool, 4, "en", { kanji, random: seeded(seed) });
				expect(choices).toHaveLength(4);
				for (const choice of choices) expect(choice.label).toMatch(shape);
				const correct = choices.filter((choice) => choice.correct);
				expect(correct).toHaveLength(1);
				expect(isCorrectAnswer(correct[0].label, sun, "en", kanji)).toBe(true);
				// No other option is also a reading of this kanji.
				for (const wrong of choices.filter((choice) => !choice.correct)) {
					expect(isCorrectAnswer(wrong.label, sun, "en", kanji)).toBe(false);
				}
			}
		});
	}

	test("readings need no translation: an untranslated kanji still gets options in Portuguese", () => {
		const untranslated = curriculumKanji.find((item) => item.kanji === "藤");
		if (!untranslated) throw new Error("no 藤");
		expect(buildChoices(untranslated, [untranslated], 4, "pt-BR")).toEqual([]);
		const choices = buildChoices(untranslated, pool, 4, "pt-BR", { kanji: "hiragana" });
		expect(choices).toHaveLength(4);
		expect(choices.some((choice) => choice.correct)).toBe(true);
	});

	test("a 3×3 grid is filled with distinct readings", () => {
		const labels = buildChoices(sun, pool, 9, "en", { kanji: "romaji", random: seeded(3) }).map(
			(choice) => choice.label,
		);
		expect(labels).toHaveLength(9);
		expect(new Set(labels).size).toBe(9);
	});

	test("the label of a kanji follows the script asked for", () => {
		expect(choiceLabel(sun, "en", "meaning")).toBe("day");
		expect(choiceLabel(sun, "en", "romaji")).toBe("nichi");
		expect(choiceLabel(sun, "en", "hiragana")).toBe("にち");
		expect(choiceLabel(sun, "en", "katakana")).toBe("ニチ");
	});
});
