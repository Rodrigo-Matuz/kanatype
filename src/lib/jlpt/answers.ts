import type { Language } from "@/i18n/translation";
import { getLocalizedMeanings } from "../../data/jlpt/meanings";
import type { JapaneseItem } from "../../types";
import { normalizeAnswer, normalizeMeaningAnswer } from "../practice/practice";
import { readingAnswers } from "../practice/readingLabel";
import { isReadingAnswer, type KanjiAnswer } from "./readings";

/**
 * Whether a typed answer (or the label of an option) is right. A kanji asks for one thing at a
 * time: its meaning, or its reading written in romaji, hiragana or katakana (`kanji`).
 */
export function isCorrectAnswer(
	answer: string,
	item: JapaneseItem,
	language: Language = "en",
	kanji: KanjiAnswer = "meaning",
): boolean {
	const normalized = normalizeAnswer(answer);
	if (!normalized) return false;
	if (item.type === "kanji") {
		if (kanji !== "meaning") return isReadingAnswer(answer, item, kanji);
		const candidates = getLocalizedMeanings(item, language) ?? [];
		const normalizedMeaning = normalizeMeaningAnswer(answer);
		return candidates.some(
			(meaning) =>
				normalizeMeaningAnswer(meaning) === normalizedMeaning ||
				normalizeMeaningAnswer(meaning.replace(/\s+\([^()]+\)$/, "")) === normalizedMeaning,
		);
	}
	return readingAnswers(item.romaji, language).some(
		(reading) => normalized === normalizeAnswer(reading),
	);
}
