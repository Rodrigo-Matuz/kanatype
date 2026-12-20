import { getDataByTypes } from "@/data";
import curriculum from "@/data/jlpt/curriculum.json";
import ptMeanings from "@/data/jlpt/pt-meanings.json";
import { getPairs } from "@/data/pairs";
import type { Language } from "@/i18n/translation";
import { filterKanjiByLevel, type JLPTLevel, type JLPTScope } from "@/lib/jlpt/filter";
import type { KanaMode } from "@/lib/practice/modes";
import type { JapaneseItem, KanaScript, MeaningKanjiItem, ScriptType } from "@/types";

/**
 * The kanji part of the practice settings: the JLPT `level` (5 is the easiest) and whether
 * `scope` is that level only (`exact`) or that level and the easier ones (`through`). It is
 * stored as a preference and read by `getPracticePool`.
 */
export type PracticeSelection = { level: JLPTLevel; scope: JLPTScope };

// The dictionary supplies meanings for recognition prompts, NOT context-free romaji readings.
const meaningQuestions: MeaningKanjiItem[] = curriculum.map((item) => ({
	...item,
	type: "kanji",
	question: "meaning",
	jlptLevel: item.jlptLevel as JLPTLevel,
}));

/**
 * The Portuguese meanining pool only includes kanji that have a Portuguese
 * glossary entry. Kanji without translation stay accessible in the reference
 * but are excluded from Portuguese practice so the app never accepts English
 * answers in a Portuguese session.
 */
const translatedMeanings = (item: MeaningKanjiItem): boolean =>
	item.kanji in ptMeanings && ptMeanings[item.kanji as keyof typeof ptMeanings]?.length > 0;

/**
 * The items to practise: kana of the chosen scripts (hiragana/katakana pairs when `kanaMode` is
 * `paired` and both are on), plus kanji of the selected level and scope. In languages other than
 * English, only kanji that have a translated meaning are included.
 */
export function getPracticePool(
	types: ScriptType[],
	selection: PracticeSelection,
	language: Language = "en",
	kanaMode: KanaMode = "mixed",
): JapaneseItem[] {
	const kanaTypes = types.filter((type): type is KanaScript => type !== "kanji");
	// Paired kana need both scripts; with only one on, the mode has nothing to pair.
	const paired = kanaMode === "paired" && kanaTypes.length === 2;
	const pool: JapaneseItem[] = paired ? getPairs() : getDataByTypes(kanaTypes);
	if (!types.includes("kanji")) return pool;

	const eligible =
		language === "en" ? meaningQuestions : meaningQuestions.filter(translatedMeanings);
	return [...pool, ...filterKanjiByLevel(eligible, selection.level, selection.scope)];
}

/**
 * Every curriculum kanji of every JLPT level as a meaning-question item, with no filtering by
 * level or language. The reference table and tests use it; practice goes through
 * `getPracticePool`.
 */
export const curriculumKanji = meaningQuestions;
