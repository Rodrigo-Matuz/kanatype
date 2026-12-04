import { localizedMeanings } from "@/i18n/locales.generated";
import type { Language } from "@/i18n/translation";
import type { JapaneseItem } from "@/types";

/**
 * Kanji meanings in the given language: the curriculum's English glosses, or the language's
 * `src/data/jlpt/<code>-meanings.json`. Null when the language has no meaning for this kanji,
 * so it is not asked as a meaning question in that language.
 */
export function getLocalizedMeanings(
	item: JapaneseItem,
	language: Language,
): readonly string[] | null {
	if (item.type !== "kanji") return null;
	if (language === "en") return item.meanings;
	const glosses = localizedMeanings[language]?.[item.kanji];
	return glosses?.length ? glosses : null;
}
