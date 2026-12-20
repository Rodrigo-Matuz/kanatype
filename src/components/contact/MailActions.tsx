import { ClipboardCopy, Copy, Mail } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { copyText } from "@/lib/platform/clipboard";
import { openMail } from "@/lib/platform/openExternal";
import { systemConfirmsCopy } from "@/lib/platform/platform";
import { contactAddress, mailtoLink } from "@/lib/plus/contact";

/**
 * The end of every "write to me" window: the email as it will read, then three ways to send it.
 * Nothing is sent by KanaType; the address appears only here, after the window has been opened.
 */
export default function MailActions({ subject, body }: { subject: string; body: string }) {
	const { t } = useLanguage();
	const [status, setStatus] = useState("");
	const address = contactAddress();

	const copy = async (text: string) => {
		const ok = await copyText(text);
		// Android 13 and later shows its own "Copied" notice.
		setStatus(
			ok ? (systemConfirmsCopy() ? "" : t("contact.mail.copied")) : t("contact.mail.failed"),
		);
	};

	return (
		<>
			<p className="mcp-label">{t("contact.mail.preview")}</p>
			<pre className="mcp-text-preview plus-preview">{`${subject}\n\n${body}`}</pre>

			<p className="text-hint">
				{t("contact.mail.noMail")} <code className="plus-address">{address}</code>
			</p>
			<output className="text-hint">{status}</output>

			<div className="dialog-actions plus-actions">
				<Button type="button" variant="outline" onClick={() => void copy(address)}>
					<Copy aria-hidden="true" size={16} />
					{t("contact.mail.copyAddress")}
				</Button>
				<Button type="button" variant="outline" onClick={() => void copy(body)}>
					<ClipboardCopy aria-hidden="true" size={16} />
					{t("contact.mail.copyMessage")}
				</Button>
				<Button
					type="button"
					variant="default"
					onClick={() => void openMail(mailtoLink(address, subject, body))}
				>
					<Mail aria-hidden="true" size={16} />
					{t("contact.mail.write")}
				</Button>
			</div>
		</>
	);
}
