import { getLocalizedMeanings } from "@/data/jlpt/meanings";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { JapaneseItem } from "@/types";

type Props = { item: JapaneseItem; onCopy?: (character: string) => void };

export function CharacterCard({ item, onCopy }: Props) {
	const { language, t } = useLanguage();
	const character = item.type === "kanji" ? item.kanji : item.kana;
	const meanings = getLocalizedMeanings(item, language);

	return (
		<button
			type="button"
			className="character-card border border-border bg-card p-4 text-center transition-colors hover:border-primary"
			onClick={() => onCopy?.(character)}
		>
			<span className="mb-3 block text-5xl leading-none" lang="ja">
				{character}
			</span>
			<span className="block font-medium text-foreground text-sm">
				{item.type === "kanji"
					? [...item.onReadings, ...item.kunReadings].join(" · ")
					: item.romaji}
			</span>
			{item.type === "kanji" && (
				<span className="mt-2 block text-muted-foreground text-xs leading-snug">
					{`N${item.jlptLevel} · ${meanings?.join(", ") ?? t("reference.meaningMissing")}`}
				</span>
			)}
			<span className="sr-only">{t("reference.copyHint")}</span>
		</button>
	);
}
