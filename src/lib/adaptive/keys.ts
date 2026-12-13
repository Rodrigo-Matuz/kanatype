import type { Language } from "@/i18n/translation";
import { PAIR_CREDIT, type PromptCredit } from "@/lib/adaptive/model";
import { isCorrectAnswer } from "@/lib/jlpt/answers";
import type { KanjiAnswer } from "@/lib/jlpt/readings";
import type { JapaneseItem } from "@/types";

/**
 * Stable identity of a prompt, independent of list order and UI language (a meaning is the
 * same concept in English and Portuguese, so both share one progress entry).
 */
export function promptKey(item: JapaneseItem): string {
	if (item.type === "kanji") return `kanji-meaning:${item.kanji}`;
	// A pair is keyed by its hiragana, so it never collides with the single-script entries.
	if (item.type === "pair") return `pair:${item.hiragana}`;
	return `${item.type}:${item.kana}`;
}

/** The single-script prompts a pair answer also counts for, at the pair weight. */
export function scriptCredits(item: JapaneseItem): PromptCredit[] {
	if (item.type !== "pair") return [];
	return [
		{ key: `hiragana:${item.hiragana}`, weight: PAIR_CREDIT },
		{ key: `katakana:${item.katakana}`, weight: PAIR_CREDIT },
	];
}

/**
 * Prompts in the pool whose accepted answer is `answer`: typing "nu" for め points at ぬ.
 * These become contrast partners, asked soon so the learner practises telling them apart.
 */
export function answerOwners(
	answer: string,
	current: JapaneseItem,
	pool: readonly JapaneseItem[],
	language: Language,
	kanji: KanjiAnswer = "meaning",
): string[] {
	if (!answer.trim()) return [];
	const self = promptKey(current);
	const owners = new Set<string>();
	for (const item of pool) {
		if (item.type !== current.type) continue;
		const key = promptKey(item);
		if (key !== self && isCorrectAnswer(answer, item, language, kanji)) owners.add(key);
	}
	return [...owners].slice(0, 3);
}
