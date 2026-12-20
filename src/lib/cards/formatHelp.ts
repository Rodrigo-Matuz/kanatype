import type { TranslationKey } from "@/i18n/translation";

/**
 * How cards are written in a file. The "Show me the file format" help and the prompt that is
 * copied for an AI both read these, so the two cannot say different things.
 */
export const FORMAT_RULE_KEYS = [
	"cards.import.format.line",
	"cards.import.format.answers",
	"cards.import.format.bar",
	"cards.import.format.front",
	"cards.import.format.deck",
	"cards.import.format.tags",
	"cards.import.format.comment",
	"cards.import.format.limits",
] as const satisfies readonly TranslationKey[];

/**
 * A short sample card file in the text format, shown in the file-format help and put in the prompt
 * copied for an AI.
 */
export const FORMAT_EXAMPLE = `#deck: Japanese::Food
#tags: n5 food
すし::sushi
ごはん::rice|meal
たべもの

#deck: Japanese::Animals
犬::dog|hound`;
