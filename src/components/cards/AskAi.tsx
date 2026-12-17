import { Bot, Copy } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { useLanguage } from "@/i18n/LanguageProvider";
import { cardsPrompt } from "@/lib/cards/aiPrompt";
import { FORMAT_EXAMPLE, FORMAT_RULE_KEYS } from "@/lib/cards/formatHelp";
import { copyText } from "@/lib/clipboard";

/**
 * "Ask an AI to make your cards": say what you want, copy a ready prompt (your request, then how
 * cards are written), paste it into any AI, and bring its answer back: pasted in the box below,
 * or saved as a .txt file and added with the file button. The prompt is only copied; KanaType
 * sends nothing.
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
		<Disclosure
			className="ask-ai"
			title={t("cards.ai.title")}
			icon={<Bot aria-hidden="true" size={18} />}
		>
			<ol className="disclosure-steps">
				<li>{t("cards.ai.step1")}</li>
				<li>{t("cards.ai.step2")}</li>
				<li>{t("cards.ai.step3")}</li>
			</ol>
			<label className="text-label" htmlFor={`${id}-request`}>
				{t("cards.ai.label")}
			</label>
			<textarea
				id={`${id}-request`}
				className="text-input"
				rows={5}
				value={request}
				maxLength={4000}
				placeholder={t("cards.ai.placeholder")}
				aria-describedby={`${id}-hint`}
				onChange={(event) => setRequest(event.target.value)}
			/>
			<p id={`${id}-hint`} className="text-hint">
				{t("cards.ai.hint")}
			</p>
			<div className="text-actions">
				<Button type="button" variant="default" onClick={() => void copy()}>
					<Copy aria-hidden="true" size={16} />
					{t("cards.ai.copy")}
				</Button>
			</div>
		</Disclosure>
	);
}
