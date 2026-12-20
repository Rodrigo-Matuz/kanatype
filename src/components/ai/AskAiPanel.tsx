import { Bot, Copy } from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { Disclosure } from "@/components/ui/disclosure";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import { copyText } from "@/lib/platform/clipboard";

/**
 * The "Ask an AI" panel of the Cards and Text pages: three steps, a box for what the learner wants,
 * and a button that copies a ready prompt to paste into any AI. KanaType sends nothing. The two pages
 * differ in their translation keys (`cards.ai.*` or `text.ai.*`), in how the prompt is written, and
 * in the choices the text page puts between the hint and the button (`children`).
 */
export default function AskAiPanel({
	keys,
	buildPrompt,
	notify,
	children,
}: {
	keys: "cards.ai" | "text.ai";
	buildPrompt: (request: string) => string;
	notify: Notify;
	children?: ReactNode;
}) {
	const { t } = useLanguage();
	const id = useId();
	const [request, setRequest] = useState("");

	const copy = async () => {
		const ok = await copyText(buildPrompt(request));
		if (ok) notify(t(`${keys}.copied`));
		else notify(t(`${keys}.failed`), "error");
	};

	return (
		<Disclosure
			className="ask-ai"
			title={t(`${keys}.title`)}
			icon={<Bot aria-hidden="true" size={18} />}
		>
			<ol className="disclosure-steps">
				<li>{t(`${keys}.step1`)}</li>
				<li>{t(`${keys}.step2`)}</li>
				<li>{t(`${keys}.step3`)}</li>
			</ol>
			<label className="text-label" htmlFor={`${id}-request`}>
				{t(`${keys}.label`)}
			</label>
			<textarea
				id={`${id}-request`}
				className="text-input"
				rows={5}
				value={request}
				maxLength={4000}
				placeholder={t(`${keys}.placeholder`)}
				aria-describedby={`${id}-hint`}
				onChange={(event) => setRequest(event.target.value)}
			/>
			<p id={`${id}-hint`} className="text-hint">
				{t(`${keys}.hint`)}
			</p>
			{children}
			<div className="text-actions">
				<Button type="button" variant="default" onClick={() => void copy()}>
					<Copy aria-hidden="true" size={16} />
					{t(`${keys}.copy`)}
				</Button>
			</div>
		</Disclosure>
	);
}
