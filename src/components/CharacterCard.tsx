import { getLocalizedMeanings } from "@/data/jlpt/meanings";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { JapaneseItem } from "@/types";

type Props = { item: JapaneseItem; onCopy?: (character: string) => void };

export function CharacterCard({ item, onCopy }: Props) {
	const { language, t } = useLanguage();
	const character = item.type === "kanji" ? item.kanji : item.kana;
	const meanings = getLocalizedMeanings(item, language);
	const readings =
		item.type === "kanji" ? [...item.onReadings, ...item.kunReadings].join(" · ") : item.romaji;
	const meaning =
		item.type === "kanji"
			? `N${item.jlptLevel} · ${meanings?.join(", ") ?? t("reference.meaningMissing")}`
			: null;
	// Compact tiles truncate kanji details; the full text stays in the tooltip and accessible name.
	const details = meaning ? `${readings} — ${meaning}` : readings;

	return (
		<button
			type="button"
			className="character-card"
			data-type={item.type}
			title={details}
			aria-label={`${character}, ${details}. ${t("reference.copyHint")}`}
			onClick={() => onCopy?.(character)}
		>
			<span className="character-card-glyph" lang="ja" aria-hidden="true">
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
