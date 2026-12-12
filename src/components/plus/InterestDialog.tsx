import { ClipboardCopy, Copy, Mail } from "lucide-react";
import { useId, useMemo, useState } from "react";
import Dialog from "@/components/Dialog";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { copyText } from "@/lib/clipboard";
import { openMail } from "@/lib/openExternal";
import { systemConfirmsCopy } from "@/lib/platform";
import {
	contactAddress,
	interestMessage,
	mailtoLink,
	PLUS_FEATURES,
	type PlusFeature,
} from "@/lib/plus/contact";

/**
 * A window to say "I'm interested": pick the ideas you like, then open a prepared email in your
 * own mail app. Nothing is sent by KanaType; the address appears only here, after the window opens.
 */
export default function InterestDialog({ onClose }: { onClose: () => void }) {
	const { t } = useLanguage();
	const [chosen, setChosen] = useState<readonly PlusFeature[]>([]);
	const [status, setStatus] = useState("");
	const id = useId();
	const address = contactAddress();
	const message = useMemo(
		() =>
			interestMessage({
				subject: t("plus.mail.subject"),
				hello: t("plus.mail.hello"),
				interested: t("plus.mail.interested"),
				ideasLabel: t("plus.mail.ideas"),
				ideas: PLUS_FEATURES.filter((feature) => chosen.includes(feature)).map((feature) =>
					t(`plus.feature.${feature}.title`),
				),
				more: t("plus.mail.more"),
				thanks: t("plus.mail.thanks"),
			}),
		[chosen, t],
	);

	const copy = async (text: string) => {
		const ok = await copyText(text);
		// Android 13 and later shows its own "Copied" notice.
		setStatus(
			ok
				? systemConfirmsCopy()
					? ""
					: t("plus.interest.copied")
				: t("plus.interest.failed"),
		);
	};

	return (
		<Dialog title={t("plus.interest.dialogTitle")} onClose={onClose} className="plus-dialog">
			<fieldset className="plus-pick">
				<legend>{t("plus.interest.pick")}</legend>
				{PLUS_FEATURES.map((feature) => (
					<label key={feature} className="plus-pick-row" htmlFor={`${id}-${feature}`}>
						<input
							id={`${id}-${feature}`}
							type="checkbox"
							checked={chosen.includes(feature)}
							onChange={(event) =>
								setChosen((now) =>
									event.target.checked
										? [...now, feature]
										: now.filter((item) => item !== feature),
								)
							}
						/>
						<span>{t(`plus.feature.${feature}.title`)}</span>
					</label>
				))}
			</fieldset>

			<p className="mcp-label">{t("plus.interest.preview")}</p>
			<pre className="mcp-text-preview plus-preview">{`${message.subject}\n\n${message.body}`}</pre>

			<p className="text-hint">
				{t("plus.interest.noMail")} <code className="plus-address">{address}</code>
			</p>
			<output className="text-hint">{status}</output>

			<div className="dialog-actions plus-actions">
				<Button type="button" variant="outline" onClick={() => void copy(address)}>
					<Copy aria-hidden="true" size={16} />
					{t("plus.interest.copyAddress")}
				</Button>
				<Button type="button" variant="outline" onClick={() => void copy(message.body)}>
					<ClipboardCopy aria-hidden="true" size={16} />
					{t("plus.interest.copyMessage")}
				</Button>
				<Button
					type="button"
					variant="default"
					onClick={() =>
						void openMail(mailtoLink(address, message.subject, message.body))
					}
				>
					<Mail aria-hidden="true" size={16} />
					{t("plus.interest.write")}
				</Button>
			</div>
		</Dialog>
	);
}
