import { useLanguage } from "@/i18n/LanguageProvider";
import { promptGlyphs } from "@/lib/prompt";
import type { JapaneseItem } from "@/types";

type Props = { item: JapaneseItem };

/** The character and its question; how to answer is in the answer area's label. */
export default function Display({ item }: Props) {
	const { t } = useLanguage();
	const pair = item.type === "pair";

	return (
		<div className="character-display">
			{item.type === "pair" ? (
				<span className="character-glyph character-pair" lang="ja">
					{promptGlyphs(item).map((glyph, index) => {
						const script = index === 0 ? "hiragana" : "katakana";
						return (
							<span key={script} className="pair-half" data-script={script}>
								<span className="pair-glyph">{glyph}</span>
								<span className="pair-label">{t(`app.scripts.${script}`)}</span>
							</span>
						);
					})}
				</span>
			) : (
				<span className="character-glyph" lang="ja">
					{promptGlyphs(item)[0]}
				</span>
			)}
			<p className="character-caption">
				{item.type === "kanji" && item.question === "meaning"
					? t("display.meaningPrompt", { level: item.jlptLevel })
					: pair
						? t("display.pairPrompt")
						: t("display.readingPrompt")}
			</p>
		</div>
	);
}
