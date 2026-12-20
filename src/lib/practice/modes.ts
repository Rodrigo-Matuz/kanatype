import type { AnswerFormat } from "@/lib/adaptive/model";
import type { AnswerSettings } from "@/lib/practice/choices";
import type { JapaneseItem } from "@/types";

/**
 * The practice modes as data. An item kind is what is asked (a kana, or a kanji meaning); an
 * answer format is how it is answered. A new kind or format is added here and in the page's view
 * map, not by branching inside the session.
 */
export type ItemKind = JapaneseItem["type"];

/** With both kana scripts on: practise them mixed in one pool, or as hiragana/katakana pairs. */
export type KanaMode = "mixed" | "paired";
/** Every `KanaMode`, used by the `kanaMode` preference to check a stored value. */
export const kanaModes: readonly KanaMode[] = ["mixed", "paired"];

/** The translation key of the label of each `ItemKind`. */
export const itemKinds: Record<ItemKind, { labelKey: `app.scripts.${ItemKind}` }> = {
	hiragana: { labelKey: "app.scripts.hiragana" },
	katakana: { labelKey: "app.scripts.katakana" },
	pair: { labelKey: "app.scripts.pair" },
	kanji: { labelKey: "app.scripts.kanji" },
};

type FormatInfo = {
	/** The answer-mode setting that selects this format. */
	settings: FormatSettings;
	/** Card tagline shown above the prompt. */
	taglineKey: "practice.card.tagline" | "practice.card.taglineChoice";
};

/** The part of the answer settings that decides the format (not what a kanji asks for). */
export type FormatSettings = Pick<AnswerSettings, "style" | "choices">;

/**
 * For each `AnswerFormat`, the answer-mode setting that selects it and the card tagline key;
 * `formatOf` goes the other way.
 */
export const answerFormats: Record<AnswerFormat, FormatInfo> = {
	type: { settings: { style: "type", choices: 4 }, taglineKey: "practice.card.tagline" },
	"choice-4": {
		settings: { style: "choice", choices: 4 },
		taglineKey: "practice.card.taglineChoice",
	},
	"choice-9": {
		settings: { style: "choice", choices: 9 },
		taglineKey: "practice.card.taglineChoice",
	},
};

/** The answer format for the answer-mode setting (the choice count only matters for choice). */
export function formatOf(settings: FormatSettings): AnswerFormat {
	if (settings.style === "type") return "type";
	return settings.choices === 9 ? "choice-9" : "choice-4";
}
