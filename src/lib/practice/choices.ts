import { getDataByTypes } from "@/data";
import { getLocalizedMeanings } from "@/data/jlpt/meanings";
import similarKanji from "@/data/jlpt/similar.json";
import { getPairs } from "@/data/pairs";
import { curriculumKanji } from "@/data/practice-pool";
import type { Language } from "@/i18n/translation";
import { promptKey } from "@/lib/adaptive/keys";
import { need, type Progress } from "@/lib/adaptive/model";
import { isCorrectAnswer } from "@/lib/jlpt/answers";
import {
	KANJI_ANSWERS,
	type KanjiAnswer,
	readingOptions,
	readingToRomaji,
} from "@/lib/jlpt/readings";
import { normalizeMeaningAnswer } from "@/lib/practice/practice";
import { readingLabel } from "@/lib/practice/readingLabel";
import { kanaLookalike, soundSimilarity } from "@/lib/practice/similarity";
import type { JapaneseItem, KanaItem, PairItem } from "@/types";

/** How a question is answered: typed, or picked from a grid of options. */
export type AnswerStyle = "type" | "choice";
/** How many options the choice grid shows: 4 (two columns) or 9 (three columns). */
export type ChoiceCount = 4 | 9;
/**
 * The learner's answer-mode setting, saved as the `kanatype-answer-settings` preference and checked
 * by `parseAnswerSettings`. `choices` only matters when `style` is "choice".
 */
export type AnswerSettings = {
	style: AnswerStyle;
	choices: ChoiceCount;
	/** For kanji: whether the question asks for the meaning or the reading in a script. */
	kanji: KanjiAnswer;
};
/**
 * One option of the choice grid: the text shown and whether it is the right answer. `buildChoices`
 * makes exactly one option correct.
 */
export type Choice = { label: string; correct: boolean };

/**
 * The setting used when nothing valid is stored: typed answers, a 4-option grid if the learner
 * switches to choice, and kanji questions that ask for the meaning.
 */
export const defaultAnswerSettings: AnswerSettings = {
	style: "type",
	choices: 4,
	kanji: "meaning",
};

/** Validates persisted settings; anything unexpected falls back to the default. */
export function parseAnswerSettings(value: unknown): AnswerSettings {
	if (typeof value !== "object" || value === null) return defaultAnswerSettings;
	const { style, choices, kanji } = value as Partial<Record<keyof AnswerSettings, unknown>>;
	return {
		style: style === "choice" || style === "type" ? style : defaultAnswerSettings.style,
		choices: choices === 4 || choices === 9 ? choices : defaultAnswerSettings.choices,
		kanji: KANJI_ANSWERS.find((known) => known === kanji) ?? defaultAnswerSettings.kanji,
	};
}

/** The number of columns of the option grid: 3 for nine options, 2 for four. */
export function choiceColumns(count: ChoiceCount): 2 | 3 {
	return count === 9 ? 3 : 2;
}

/** A kanji item whose question asks for the meaning rather than a reading. */
const isMeaningQuestion = (item: JapaneseItem) =>
	item.type === "kanji" && item.question === "meaning";

/**
 * The text shown on an option for this item: for a kanji, the first gloss or one of its readings
 * in the chosen script (`pick` chooses which when there are several); otherwise romaji.
 */
export function choiceLabel(
	item: JapaneseItem,
	language: Language,
	kanji: KanjiAnswer = "meaning",
	pick: (count: number) => number = () => 0,
): string | null {
	if (item.type === "kanji") {
		if (kanji !== "meaning") {
			const labels = readingOptions(item, kanji);
			return labels.length === 0 ? null : labels[pick(labels.length)];
		}
		return getLocalizedMeanings(item, language)?.[0] ?? null;
	}
	return readingLabel(item.romaji, language);
}

/**
 * A shuffled copy (Fisher-Yates) using `random`, which returns numbers from 0 up to 1; the input
 * is not changed.
 */
function shuffled<T>(items: readonly T[], random: () => number): T[] {
	const result = [...items];
	for (let index = result.length - 1; index > 0; index--) {
		const swap = Math.floor(random() * (index + 1));
		[result[index], result[swap]] = [result[swap], result[index]];
	}
	return result;
}

/**
 * Distractor sources in strict order: a later tier is only used when earlier ones cannot fill
 * the grid. Kana stay within their script and small kana with small kana ("small yu" next to
 * "ka" would give the answer away); kanji come from the active pool, then the curriculum.
 */
function distractorTiers(item: JapaneseItem, pool: readonly JapaneseItem[]): JapaneseItem[][] {
	if (item.type === "kanji") return [pool.filter(isMeaningQuestion), curriculumKanji];
	const small = (candidate: JapaneseItem) =>
		candidate.type !== "kanji" && candidate.romaji.startsWith("small ");
	const sameType = pool.filter((candidate) => candidate.type === item.type);
	return [
		sameType.filter((candidate) => small(candidate) === small(item)),
		sameType,
		pool.filter((candidate) => !isMeaningQuestion(candidate)),
		item.type === "pair" ? getPairs() : getDataByTypes([item.type]),
	];
}

/**
 * Optional inputs of `buildChoices`. `random` defaults to `Math.random`. `now` (epoch ms, default
 * the current time) and `progress` set how hard the distractors are.
 */
export type ChoiceOptions = {
	random?: () => number;
	/** Background progress: personal confusions and how well the prompt is known. */
	progress?: Progress;
	now?: number;
	/** What kanji questions ask for; meanings by default. */
	kanji?: KanjiAnswer;
};

type Difficulty = "easy" | "normal" | "hard";
type Candidate = { label: string; score: number };

/** Hard and medium distractor quotas per grid; the rest are drawn at random. */
const MIX: Record<ChoiceCount, Record<Difficulty, { hard: number; medium: number }>> = {
	4: {
		easy: { hard: 1, medium: 1 },
		normal: { hard: 1, medium: 2 },
		hard: { hard: 2, medium: 1 },
	},
	9: {
		easy: { hard: 2, medium: 3 },
		normal: { hard: 3, medium: 3 },
		hard: { hard: 4, medium: 3 },
	},
};
const HARD = 2.5;
const MEDIUM = 0.9;

/**
 * How hard the wrong options should be. Normal without progress; hard for a prompt with four or
 * more lapses; otherwise by `need` (how likely the learner is to fail it): above 0.6 easy, below
 * 0.3 hard, else normal.
 */
function difficultyOf(item: JapaneseItem, options: ChoiceOptions): Difficulty {
	if (!options.progress) return "normal";
	const stats = options.progress.prompts[promptKey(item)];
	if (stats && stats.lapses >= 4) return "hard"; // leech: train the distinction
	const chance = need(stats, options.now ?? Date.now());
	if (chance > 0.6) return "easy"; // still learning it: one trap, not an ambush
	return chance < 0.3 ? "hard" : "normal";
}

/**
 * How tempting a wrong option is for this prompt: the learner's own past mistakes first, then
 * look-alike glyphs and near sounds for kana, look-alike kanji and gloss shape for kanji.
 */
function scoreCandidate(
	item: JapaneseItem,
	candidate: JapaneseItem,
	label: string,
	correct: string,
	language: Language,
	confusions: Readonly<Record<string, number>>,
	kanji: KanjiAnswer,
): number {
	let score = confusions[label.trim().toLowerCase()] ? 4 : 0;
	if (item.type === "kanji") {
		if (candidate.type !== "kanji") return score;
		// The gloss of a look-alike kanji (末 "end" against 未 "not yet") forces a careful read.
		if (lookalikeKanji[item.kanji]?.includes(candidate.kanji)) score += 3;
		if (candidate.jlptLevel === item.jlptLevel) score += 0.5;
		// A reading is told apart by its sound, a meaning by the shape of the gloss.
		if (kanji !== "meaning") {
			return score + 2 * soundSimilarity(readingToRomaji(correct), readingToRomaji(label));
		}
		return score + glossShape(correct, label, language);
	}
	if (looksAlike(item, candidate)) score += 3;
	if (candidate.type !== "kanji") score += 2 * soundSimilarity(item.romaji, candidate.romaji);
	return score;
}

/** Same-script kana that look alike; a pair does when either of its glyphs does. */
function looksAlike(item: KanaItem | PairItem, candidate: JapaneseItem): boolean {
	if (item.type === "pair") {
		return (
			candidate.type === "pair" &&
			(kanaLookalike(item.hiragana, candidate.hiragana, "hiragana") ||
				kanaLookalike(item.katakana, candidate.katakana, "katakana"))
		);
	}
	return candidate.type === item.type && kanaLookalike(item.kana, candidate.kana, item.type);
}

/** Look-alike kanji (siikamiika/similar-kanji, MIT), symmetric, limited to the curriculum. */
const lookalikeKanji: Readonly<Record<string, readonly string[]>> = similarKanji;

const PT_VERB = /^[\p{L}]+(?:ar|er|ir|or)(?:-se)?$/iu;

/**
 * Whether two glosses have the same "shape", so length or grammar doesn't give the answer away:
 * Portuguese infinitives with infinitives, and the same word count at a similar length.
 */
export function glossShape(a: string, b: string, language: Language): number {
	let score = 0;
	if (language === "pt-BR" && PT_VERB.test(a.trim()) && PT_VERB.test(b.trim())) score += 1;
	const words = (text: string) => text.trim().split(/\s+/).length;
	if (words(a) === words(b) && Math.abs(a.length - b.length) <= 2) score += 0.4;
	return score;
}

/** Weighted sampling without replacement (weight 1 + score keeps every candidate possible). */
function takeWeighted(from: Candidate[], count: number, random: () => number): Candidate[] {
	const taken: Candidate[] = [];
	const left = [...from];
	while (taken.length < count && left.length > 0) {
		let target = random() * left.reduce((sum, candidate) => sum + 1 + candidate.score, 0);
		let index = 0;
		for (; index < left.length - 1; index++) {
			target -= 1 + left[index].score;
			if (target < 0) break;
		}
		taken.push(...left.splice(index, 1));
	}
	return taken;
}

/**
 * Builds up to `count` options containing exactly one correct answer. Distractors are never
 * accepted answers for the prompt (e.g. ぢ is not offered against じ, both "ji"), and labels
 * are unique after accent/case normalization.
 *
 * Options mix hard distractors (look-alikes, the learner's own confusions), medium ones (near
 * sounds) and random ones. How many are hard follows how well the prompt is known: new or weak
 * prompts get one trap, well-known prompts and leeches mostly traps.
 */
export function buildChoices(
	item: JapaneseItem,
	pool: readonly JapaneseItem[],
	count: ChoiceCount,
	language: Language,
	options: ChoiceOptions = {},
): Choice[] {
	const random = options.random ?? Math.random;
	const kanji = options.kanji ?? "meaning";
	const pickFrom = (count: number) => Math.floor(random() * count);
	const correct = choiceLabel(item, language, kanji, pickFrom);
	// Transient state (e.g. an untranslated kanji during a language switch, before the
	// parent picks an eligible question): offer nothing rather than a grid with no answer.
	if (!correct) return [];

	const confusions = options.progress?.prompts[promptKey(item)]?.confusions ?? {};
	const seen = new Set([normalizeMeaningAnswer(correct)]);
	const eligible: Candidate[] = [];
	for (const tier of distractorTiers(item, pool)) {
		if (eligible.length >= count - 1) break;
		for (const candidate of tier) {
			const label = choiceLabel(candidate, language, kanji, pickFrom);
			if (!label) continue;
			const key = normalizeMeaningAnswer(label);
			if (seen.has(key) || isCorrectAnswer(label, item, language, kanji)) continue;
			seen.add(key);
			eligible.push({
				label,
				score: scoreCandidate(item, candidate, label, correct, language, confusions, kanji),
			});
		}
	}

	const mix = MIX[count][difficultyOf(item, options)];
	const hard = eligible.filter((candidate) => candidate.score >= HARD);
	const medium = eligible.filter(
		(candidate) => candidate.score >= MEDIUM && candidate.score < HARD,
	);
	const rest = eligible.filter((candidate) => candidate.score < MEDIUM);
	const picked = takeWeighted(hard, mix.hard, random);
	picked.push(...takeWeighted(medium, mix.medium + mix.hard - picked.length, random));
	const remaining = [...rest, ...medium, ...hard].filter(
		(candidate) => !picked.includes(candidate),
	);
	picked.push(...takeWeighted(remaining, count - 1 - picked.length, random));

	const choices = shuffled(
		picked.map(({ label }) => ({ label, correct: false })),
		random,
	);
	choices.splice(Math.floor(random() * (choices.length + 1)), 0, {
		label: correct,
		correct: true,
	});
	return choices;
}
