import { useState } from "react";
import AskAiPanel from "@/components/ai/AskAiPanel";
import LengthPicker from "@/components/text/LengthPicker";
import ScriptPicker from "@/components/text/ScriptPicker";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	LENGTH_DEFAULT,
	SCRIPTS_DEFAULT,
	scriptChoice,
	textPrompt,
} from "@/lib/textTyping/aiPrompt";

/**
 * "Ask an AI for a text": say what the text is about and how long it should be, copy a ready
 * prompt, paste it into any AI, and bring the answer back: pasted in the text box above, or saved
 * as a .txt file and added with "Add many at once". The prompt is only copied; KanaType sends
 * nothing.
 */
export default function AskAiText({ notify }: { notify: Notify }) {
	const { language, t } = useLanguage();
	const [length, setLength] = useState(LENGTH_DEFAULT);
	const [scripts, setScripts] = useState(SCRIPTS_DEFAULT);
	const characters = length.toLocaleString(language);

	return (
		<AskAiPanel
			keys="text.ai"
			notify={notify}
			buildPrompt={(request) =>
				textPrompt(request, {
					emptyRequest: t("text.ai.prompt.empty"),
					length: t("text.ai.prompt.length", { count: characters }),
					rules: [
						t("text.ai.prompt.rule1"),
						t(`text.ai.prompt.script.${scriptChoice(scripts)}`),
						t("text.ai.prompt.rule2"),
						t("text.ai.prompt.rule3"),
						t("text.ai.prompt.rule4"),
					],
					output: t("text.ai.prompt.output"),
				})
			}
		>
			<LengthPicker value={length} onChange={setLength} />
			<ScriptPicker value={scripts} onChange={setScripts} />
		</AskAiPanel>
	);
}
