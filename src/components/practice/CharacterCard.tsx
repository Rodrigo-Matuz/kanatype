import { useEffect, useState } from "react";
import { getLocalizedMeanings } from "@/data/jlpt/meanings";
import { useLanguage } from "@/i18n/LanguageProvider";
import { promptText } from "@/lib/practice/prompt";
import { readingLabel } from "@/lib/practice/readingLabel";
import type { JapaneseItem } from "@/types";

type Props = { item: JapaneseItem; onCopy?: (character: string, item: JapaneseItem) => void };

/** How long a tapped card flashes red. */
const FLASH_MS = 450;

/**
 * A tile showing one kana or kanji; a tap flashes it briefly and calls `onCopy` with the glyph. A
 * kanji tile also shows its JLPT level, readings and meaning; the tile cuts long text short, so
 * the full text is in the tooltip and the accessible name.
 */
export function CharacterCard({ item, onCopy }: Props) {
	const { language, t } = useLanguage();
	const character = promptText(item);
	const meanings = getLocalizedMeanings(item, language);
	const readings =
		// A no-break space keeps each "·" at the end of a line, never the start of the next.
		item.type === "kanji"
			? [...item.onReadings, ...item.kunReadings].join("\u00a0· ")
			: readingLabel(item.romaji, language);
	const level = item.type === "kanji" ? `N${item.jlptLevel}` : null;
	const meaning =
		item.type === "kanji" ? (meanings?.join(", ") ?? t("reference.meaningMissing")) : null;
	// Tiles show up to two lines of readings and four of meanings; the full text stays in the
	// tooltip and accessible name.
	const details = meaning ? `${readings} — ${level} · ${meaning}` : readings;

	const [flash, setFlash] = useState(0);
	useEffect(() => {
		if (!flash) return;
		const timer = setTimeout(() => setFlash(0), FLASH_MS);
		return () => clearTimeout(timer);
	}, [flash]);

	return (
		<button
			type="button"
			className="character-card"
			data-type={item.type}
			data-flash={flash ? "" : undefined}
			title={details}
			aria-label={`${character}, ${details}. ${t("reference.copyHint")}`}
			onClick={() => {
				setFlash((count) => count + 1);
				onCopy?.(character, item);
			}}
		>
			{level && (
				<span className="character-card-level" aria-hidden="true">
					{level}
				</span>
			)}
			<span
				className="character-card-glyph"
				lang="ja"
				aria-hidden="true"
				data-long={[...character].length > 1 ? "" : undefined}
			>
				{character}
			</span>
			<span className="character-card-reading" aria-hidden="true">
				{readings}
			</span>
			{meaning && (
				<span className="character-card-meaning" aria-hidden="true">
					{meaning}
				</span>
			)}
		</button>
	);
}
