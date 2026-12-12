import type { JapaneseItem } from "@/types";

/**
 * What tapping a reference card puts on the clipboard. By default only the character; with "copy
 * the whole card" the level, readings and meanings follow it, for example
 * `N5 万 まん, マン, ten thousand` (kun readings, then on readings, then the meanings).
 */
export function copyTextFor(
	item: JapaneseItem,
	glyph: string,
	meanings: readonly string[] | null | undefined,
	whole: boolean,
): string {
	if (!whole) return glyph;
	if (item.type === "kanji") {
		const details = [...item.kunReadings, ...item.onReadings, ...(meanings ?? [])].join(", ");
		return [`N${item.jlptLevel}`, glyph, details].filter(Boolean).join(" ");
	}
	if (item.type === "pair") return glyph;
	return `${glyph} ${item.romaji}`;
}
