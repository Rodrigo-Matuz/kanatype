import { type Language, translate } from "@/i18n/translation";

const SMALL = "small ";

/**
 * Kana data names the small kana in English ("small ya"). What the learner sees and may type is
 * in their own language, from the catalog: Portuguese reads "ya pequeno" and also accepts
 * "pequeno ya". Anything that is not a small kana is returned as it is.
 */
export function readingLabel(romaji: string, language: Language): string {
	if (!romaji.startsWith(SMALL)) return romaji;
	return translate(language, "kana.small", { reading: romaji.slice(SMALL.length) });
}

/** Every way of writing the reading that counts as right: the shown label, the other ways in the language, and the English one. */
export function readingAnswers(romaji: string, language: Language): string[] {
	if (!romaji.startsWith(SMALL)) return [romaji];
	const reading = romaji.slice(SMALL.length);
	const others = translate(language, "kana.smallAlso", { reading }).split("|");
	return [...new Set([romaji, readingLabel(romaji, language), ...others])]
		.map((answer) => answer.trim())
		.filter(Boolean);
}
