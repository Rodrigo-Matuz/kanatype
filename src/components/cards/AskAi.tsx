import AskAiPanel from "@/components/ai/AskAiPanel";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cardsPrompt } from "@/lib/cards/aiPrompt";
import { FORMAT_EXAMPLE, FORMAT_RULE_KEYS } from "@/lib/cards/formatHelp";

/**
 * "Ask an AI to make your cards": say what you want, copy a ready prompt (your request, then how
 * cards are written), paste it into any AI, and bring its answer back: pasted in the box below,
 * or saved as a .txt file and added with the file button. The prompt is only copied; KanaType
 * sends nothing.
 */
export default function AskAi({ notify }: { notify: Notify }) {
	const { t } = useLanguage();
	return (
		<AskAiPanel
			keys="cards.ai"
			notify={notify}
			buildPrompt={(request) =>
				cardsPrompt(request, {
					emptyRequest: t("cards.ai.prompt.empty"),
					intro: t("cards.ai.prompt.intro"),
					rules: FORMAT_RULE_KEYS.map((key) => t(key)),
					exampleLabel: t("cards.ai.prompt.example"),
					example: FORMAT_EXAMPLE,
					output: t("cards.ai.prompt.output"),
				})
			}
		/>
	);
}
