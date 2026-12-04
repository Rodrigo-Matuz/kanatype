import { getDataByTypes } from "@/data";
import { getLocalizedMeanings } from "@/data/jlpt/meanings";
import { curriculumKanji } from "@/data/practice-pool";
import type { Language } from "@/i18n/translation";
import { isCorrectAnswer } from "@/lib/jlpt/answers";
import { normalizeMeaningAnswer } from "@/lib/practice";
import type { JapaneseItem } from "@/types";

export type AnswerStyle = "type" | "choice";
export type ChoiceCount = 4 | 9;
export type AnswerSettings = { style: AnswerStyle; choices: ChoiceCount };
export type Choice = { label: string; correct: boolean };

export const defaultAnswerSettings: AnswerSettings = { style: "type", choices: 4 };

/** Validates persisted settings; anything unexpected falls back to the default. */
export function parseAnswerSettings(value: unknown): AnswerSettings {
	if (typeof value !== "object" || value === null) return defaultAnswerSettings;
	const { style, choices } = value as Partial<Record<keyof AnswerSettings, unknown>>;
	return {
		style: style === "choice" || style === "type" ? style : defaultAnswerSettings.style,
		choices: choices === 4 || choices === 9 ? choices : defaultAnswerSettings.choices,
	};
}

export function choiceColumns(count: ChoiceCount): 2 | 3 {
	return count === 9 ? 3 : 2;
}

const isMeaningQuestion = (item: JapaneseItem) =>
	item.type === "kanji" && item.question === "meaning";

/** The text shown on an option for this item: the first gloss for meanings, otherwise romaji. */
export function choiceLabel(item: JapaneseItem, language: Language): string | null {
	if (item.type === "kanji" && item.question === "meaning") {
		return getLocalizedMeanings(item, language)?.[0] ?? null;
	}
	return item.romaji;
}

function shuffled<T>(items: readonly T[], random: () => number): T[] {
	const result = [...items];
	for (let index = result.length - 1; index > 0; index--) {
		const swap = Math.floor(random() * (index + 1));
		[result[index], result[swap]] = [result[swap], result[index]];
	}
	return result;
}

/**
 * Distractor sources, most plausible first: the same kind of item from the active pool,
 * then the same answer format from the pool, then the full dataset for that format, so a
 * narrow selection (e.g. a single JLPT level) still fills a 3×3 grid.
 */
function distractorTiers(item: JapaneseItem, pool: readonly JapaneseItem[]): JapaneseItem[][] {
	if (item.type === "kanji" && item.question === "meaning") {
		const meanings = pool.filter(isMeaningQuestion);
		return [
			meanings.filter(
				(candidate) =>
					candidate.type === "kanji" &&
					candidate.question === "meaning" &&
					candidate.jlptLevel === item.jlptLevel,
			),
			meanings,
			curriculumKanji,
		];
	}
	const small = (candidate: JapaneseItem) =>
		!isMeaningQuestion(candidate) && /^small /.test(choiceLabel(candidate, "en") ?? "");
	const sameType = pool.filter(
		(candidate) => candidate.type === item.type && !isMeaningQuestion(candidate),
	);
	return [
		// "small yu" next to "ka" would give the answer away; match small with small.
		sameType.filter((candidate) => small(candidate) === small(item)),
		sameType,
		pool.filter((candidate) => !isMeaningQuestion(candidate)),
		getDataByTypes([item.type]),
	];
}

/**
 * Builds up to `count` options containing exactly one correct answer. Distractors are never
 * accepted answers for the prompt (e.g. ぢ is not offered against じ, both "ji"), and
 * labels are unique after accent/case normalization.
 */
export function buildChoices(
	item: JapaneseItem,
	pool: readonly JapaneseItem[],
	count: ChoiceCount,
	language: Language,
	random: () => number = Math.random,
): Choice[] {
	const correct = choiceLabel(item, language);
	// Transient state (e.g. an untranslated kanji during a language switch, before the
	// parent picks an eligible question): offer nothing rather than a grid with no answer.
	if (!correct) return [];

	const seen = new Set([normalizeMeaningAnswer(correct)]);
	const distractors: string[] = [];
	for (const tier of distractorTiers(item, pool)) {
		for (const candidate of shuffled(tier, random)) {
			if (distractors.length === count - 1) break;
			const label = choiceLabel(candidate, language);
			if (!label) continue;
			const key = normalizeMeaningAnswer(label);
			if (seen.has(key) || isCorrectAnswer(label, item, language)) continue;
			seen.add(key);
			distractors.push(label);
		}
	}

	const options = distractors.map((label) => ({ label, correct: false }));
	options.splice(Math.floor(random() * (options.length + 1)), 0, {
		label: correct,
		correct: true,
	});
	return options;
}
