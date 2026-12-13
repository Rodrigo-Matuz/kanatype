import type { Language } from "@/i18n/translation";
import { getLocalizedMeanings } from "../../data/jlpt/meanings";
import type { JapaneseItem } from "../../types";
import { normalizeAnswer, normalizeMeaningAnswer } from "../practice";
import { readingAnswers } from "../readingLabel";
import { isReadingAnswer } from "./readings";

export function isCorrectAnswer(
	answer: string,
	item: JapaneseItem,
	language: Language = "en",
): boolean {
	const normalized = normalizeAnswer(answer);
	if (!normalized) return false;
	if (item.type === "kanji") {
		const candidates = getLocalizedMeanings(item, language) ?? [];
		const normalizedMeaning = normalizeMeaningAnswer(answer);
		return (
			candidates.some(
				(meaning) =>
					normalizeMeaningAnswer(meaning) === normalizedMeaning ||
					normalizeMeaningAnswer(meaning.replace(/\s+\([^()]+\)$/, "")) ===
						normalizedMeaning,
			) ||
			// How the kanji is read counts too, in hiragana, katakana or romaji, so nobody
			// has to type a translation.
			isReadingAnswer(answer, item)
		);
	}
	return readingAnswers(item.romaji, language).some(
		(reading) => normalized === normalizeAnswer(reading),
	);
}
