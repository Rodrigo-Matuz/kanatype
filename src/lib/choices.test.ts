import { describe, expect, test } from "bun:test";
import { getDataByTypes } from "@/data";
import { curriculumKanji, getPracticePool } from "@/data/practice-pool";
import { isCorrectAnswer } from "@/lib/jlpt/answers";
import { normalizeMeaningAnswer } from "@/lib/practice";
import type { JapaneseItem } from "@/types";
import {
	buildChoices,
	choiceColumns,
	choiceLabel,
	defaultAnswerSettings,
	parseAnswerSettings,
} from "./choices";

/** Deterministic PRNG so failures reproduce. */
function seeded(seed: number) {
	let state = seed;
	return () => {
		state = (state * 1664525 + 1013904223) % 2 ** 32;
		return state / 2 ** 32;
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
		const pool = getPracticePool(["hiragana"], { mode: "reading", level: 5, scope: "through" });
		for (const seed of [1, 2, 3, 4, 5]) {
			for (const count of [4, 9] as const) {
				const item = pool[seed * 7];
				expectValidChoices(
					item,
					buildChoices(item, pool, count, "en", seeded(seed)),
					count,
				);
			}
		}
	});

	test("never offers a homophone that the prompt would also accept", () => {
		const ji = kana("じ");
		const pool = getPracticePool(["hiragana"], { mode: "reading", level: 5, scope: "through" });
		for (let seed = 0; seed < 40; seed++) {
			const choices = buildChoices(ji, pool, 9, "en", seeded(seed));
			expect(choices.filter((choice) => choice.label === "ji")).toHaveLength(1);
			expectValidChoices(ji, choices, 9);
		}
	});

	test("prefers distractors of the same script and level from the active pool", () => {
		const pool = getPracticePool(["hiragana", "kanji"], {
			mode: "reading",
			level: 5,
			scope: "through",
		});
		const hiraganaReadings = new Set(hiragana.map((item) => choiceLabel(item, "en")));
		const choices = buildChoices(kana("か"), pool, 9, "en", seeded(9));
		expect(choices.every((choice) => hiraganaReadings.has(choice.label))).toBe(true);

		const item = kanji("日");
		const meaningPool = getPracticePool(["kanji"], {
			mode: "meaning",
			level: 4,
			scope: "through",
		});
		const n5Glosses = new Set(
			meaningPool.flatMap((candidate) =>
				candidate.type === "kanji" &&
				candidate.question === "meaning" &&
				candidate.jlptLevel === 5
					? [candidate.meanings[0]]
					: [],
			),
		);
		const meaningChoices = buildChoices(item, meaningPool, 9, "en", seeded(3));
		expectValidChoices(item, meaningChoices, 9);
		expect(meaningChoices.every((choice) => n5Glosses.has(choice.label))).toBe(true);
	});

	test("matches small kana with small kana so the format does not give the answer away", () => {
		const pool = getPracticePool(["hiragana"], { mode: "reading", level: 5, scope: "through" });
		for (let seed = 0; seed < 20; seed++) {
			const small = buildChoices(kana("ゅ"), pool, 4, "en", seeded(seed));
			expect(small.every((choice) => choice.label.startsWith("small "))).toBe(true);
			const regular = buildChoices(kana("か"), pool, 9, "en", seeded(seed));
			expect(regular.some((choice) => choice.label.startsWith("small "))).toBe(false);
		}
		// Only four small hiragana exist: a 3×3 grid falls back to regular kana.
		expectValidChoices(kana("ゅ"), buildChoices(kana("ゅ"), pool, 9, "en", seeded(1)), 9);
	});

	test("uses localized glosses and fills a 3×3 grid from a one-item pool", () => {
		const item = kanji("人");
		const choices = buildChoices(item, [item], 9, "pt-BR", seeded(11));
		expectValidChoices(item, choices, 9, "pt-BR");
		expect(choices.find((choice) => choice.correct)?.label).toBe("pessoa");
	});

	test("places the correct answer in different positions", () => {
		const item = kana("あ");
		const pool = getPracticePool(["hiragana"], { mode: "reading", level: 5, scope: "through" });
		const positions = new Set(
			Array.from({ length: 30 }, (_, seed) =>
				buildChoices(item, pool, 4, "en", seeded(seed)).findIndex(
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
	expect(defaultAnswerSettings).toEqual({ style: "type", choices: 4 });
	expect(parseAnswerSettings({ style: "choice", choices: 9 })).toEqual({
		style: "choice",
		choices: 9,
	});
	expect(parseAnswerSettings({ style: "voice", choices: 16 })).toEqual(defaultAnswerSettings);
	expect(parseAnswerSettings("choice")).toEqual(defaultAnswerSettings);
	expect(choiceColumns(4)).toBe(2);
	expect(choiceColumns(9)).toBe(3);
});
