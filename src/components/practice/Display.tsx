import { Fragment } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { KanjiAnswer } from "@/lib/jlpt/readings";
import { promptGlyphs } from "@/lib/practice/prompt";
import type { JapaneseItem } from "@/types";

type Props = { item: JapaneseItem; kanji?: KanjiAnswer };

/** The character and its question; how to answer is in the answer area's label. */
export default function Display({ item, kanji = "meaning" }: Props) {
	const { t } = useLanguage();
	const pair = item.type === "pair";

	return (
		<div className="character-display">
			{item.type === "pair" ? (
				<span className="character-glyph character-pair" lang="ja">
					{promptGlyphs(item).map((glyph, index) => {
						const script = index === 0 ? "hiragana" : "katakana";
						return (
							<Fragment key={script}>
								{/* The dot between the two halves says they are one pair. */}
								{index === 1 && <span className="pair-dot" aria-hidden="true" />}
								<span className="pair-half" data-script={script}>
									<span className="pair-glyph">{glyph}</span>
									<span className="pair-label">{t(`app.scripts.${script}`)}</span>
								</span>
							</Fragment>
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
					? t(
							kanji === "meaning"
								? "display.meaningPrompt"
								: "display.kanjiReadingPrompt",
							{
								level: item.jlptLevel,
							},
						)
					: pair
						? t("display.pairPrompt")
						: t("display.readingPrompt")}
			</p>
		</div>
	);
}
