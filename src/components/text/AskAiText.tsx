import { Bot, Copy } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import { SegmentedControl } from "@/components/ui/segmented";
import { useLanguage } from "@/i18n/LanguageProvider";
import { copyText } from "@/lib/clipboard";
import {
	TEXT_SIZES,
	type TextSizeId,
	textPrompt,
	textSizeCharacters,
} from "@/lib/textTyping/aiPrompt";

/**
 * "Ask an AI for a text": say what the text is about and how long it should be, copy a ready
 * prompt, paste it into any AI, and bring the answer back: pasted in the text box above, or saved
 * as a .txt file and added with "Add many at once". The prompt is only copied; KanaType sends
 * nothing.
 */
export default function AskAiText({
	notify,
}: {
	notify: (message: string, tone?: "success" | "error") => void;
}) {
	const { language, t } = useLanguage();
	const id = useId();
	const [request, setRequest] = useState("");
	const [size, setSize] = useState<TextSizeId>("medium");
	const characters = textSizeCharacters(size).toLocaleString(language);

	const copy = async () => {
		const prompt = textPrompt(request, {
			emptyRequest: t("text.ai.prompt.empty"),
			length: t("text.ai.prompt.length", { count: characters }),
			rules: [
				t("text.ai.prompt.rule1"),
				t("text.ai.prompt.rule2"),
				t("text.ai.prompt.rule3"),
				t("text.ai.prompt.rule4"),
			],
			output: t("text.ai.prompt.output"),
		});
		const ok = await copyText(prompt);
		if (ok) notify(t("text.ai.copied"));
		else notify(t("text.ai.failed"), "error");
	};

	return (
		<Disclosure
			className="ask-ai"
			title={t("text.ai.title")}
			icon={<Bot aria-hidden="true" size={18} />}
		>
			<ol className="disclosure-steps">
				<li>{t("text.ai.step1")}</li>
				<li>{t("text.ai.step2")}</li>
				<li>{t("text.ai.step3")}</li>
			</ol>
			<label className="text-label" htmlFor={`${id}-request`}>
				{t("text.ai.label")}
			</label>
			<textarea
				id={`${id}-request`}
				className="text-input"
				rows={5}
				value={request}
				maxLength={4000}
				placeholder={t("text.ai.placeholder")}
				aria-describedby={`${id}-hint`}
				onChange={(event) => setRequest(event.target.value)}
			/>
			<p id={`${id}-hint`} className="text-hint">
				{t("text.ai.hint")}
			</p>
			<SegmentedControl
				legend={t("text.ai.size.legend")}
				value={size}
				onChange={setSize}
				options={TEXT_SIZES.map((option) => ({
					value: option.id,
					label: t(`text.ai.size.${option.id}`),
				}))}
			/>
			<p className="text-hint">{t("text.ai.size.note", { count: characters })}</p>
			<div className="text-actions">
				<Button type="button" variant="default" onClick={() => void copy()}>
					<Copy aria-hidden="true" size={16} />
					{t("text.ai.copy")}
				</Button>
			</div>
		</Disclosure>
	);
}
