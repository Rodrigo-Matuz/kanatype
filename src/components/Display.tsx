import { useLanguage } from "@/i18n/LanguageProvider";
import type { AnswerStyle } from "@/lib/choices";
import type { JapaneseItem } from "@/types";

type Props = { item: JapaneseItem; answerStyle?: AnswerStyle };

export default function Display({ item, answerStyle = "type" }: Props) {
	const { language, t } = useLanguage();
	const character = item.type === "kanji" ? item.kanji : item.kana;
	const choice = answerStyle === "choice";

	return (
		<div className="character-display">
			<span className="character-glyph" lang="ja">
				{character}
			</span>
			<p className="character-caption">
				{item.type === "kanji" && item.question === "meaning"
					? t(
							language === "pt-BR"
								? choice
									? "display.meaningPromptPtChoice"
									: "display.meaningPromptPt"
								: choice
									? "display.meaningPromptChoice"
									: "display.meaningPrompt",
							{
								level: item.jlptLevel,
							},
						)
					: t("display.readingPrompt")}
			</p>
		</div>
	);
}
