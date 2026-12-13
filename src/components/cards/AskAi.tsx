import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cardsPrompt } from "@/lib/cards/aiPrompt";
import { FORMAT_EXAMPLE, FORMAT_RULE_KEYS } from "@/lib/cards/formatHelp";
import { copyText } from "@/lib/clipboard";

/**
 * "Ask an AI to make your cards": say what you want, copy a ready prompt (your request, then how
 * cards are written), paste it into any AI, and paste its answer into the box below. The prompt
 * is only copied; KanaType sends nothing.
 */
export default function AskAi({
	notify,
}: {
	notify: (message: string, tone?: "success" | "error") => void;
}) {
	const { t } = useLanguage();
	const id = useId();
	const [request, setRequest] = useState("");

	const copy = async () => {
		const prompt = cardsPrompt(request, {
			emptyRequest: t("cards.ai.prompt.empty"),
			intro: t("cards.ai.prompt.intro"),
			rules: FORMAT_RULE_KEYS.map((key) => t(key)),
			exampleLabel: t("cards.ai.prompt.example"),
			example: FORMAT_EXAMPLE,
			output: t("cards.ai.prompt.output"),
		});
		const ok = await copyText(prompt);
		if (ok) notify(t("cards.ai.copied"));
		else notify(t("cards.ai.failed"), "error");
	};

	return (
		<div className="text-form ask-ai">
			<h3>{t("cards.ai.title")}</h3>
			<p className="text-hint">{t("cards.ai.hint")}</p>
			<label className="text-label" htmlFor={`${id}-request`}>
				{t("cards.ai.label")}
			</label>
			<textarea
				id={`${id}-request`}
				className="text-input"
				rows={4}
				value={request}
				maxLength={4000}
				placeholder={t("cards.ai.placeholder")}
				onChange={(event) => setRequest(event.target.value)}
			/>
			<div className="text-actions">
				<Button type="button" variant="outline" onClick={() => void copy()}>
					{t("cards.ai.copy")}
				</Button>
			</div>
		</div>
	);
}
