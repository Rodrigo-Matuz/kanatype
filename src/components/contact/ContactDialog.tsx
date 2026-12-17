import { useId, useMemo, useState } from "react";
import Dialog from "@/components/Dialog";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	CONTACT_TOPICS,
	type ContactTopic,
	contactMessage,
	systemKind,
} from "@/lib/contact/message";
import { detectEnv } from "@/lib/platform";
import packageJson from "../../../package.json";
import MailActions from "./MailActions";

/**
 * "Write to me": a question, a problem, something nice, or a language you would like. You choose
 * what to say, see the whole email, and send it from your own mail app. Nothing goes anywhere
 * from here; the version and system are added only if you tick the box.
 */
export default function ContactDialog({
	onClose,
	initialTopic = "question",
}: {
	onClose: () => void;
	initialTopic?: ContactTopic;
}) {
	const { t } = useLanguage();
	const id = useId();
	const [topic, setTopic] = useState<ContactTopic>(initialTopic);
	const [message, setMessage] = useState("");
	const [wanted, setWanted] = useState("");
	const [canHelp, setCanHelp] = useState(false);
	// Left alone, the details follow the topic: on for a problem, off for the rest.
	const [details, setDetails] = useState<boolean | null>(null);
	const withDetails = details ?? topic === "problem";

	const email = useMemo(() => {
		const system = systemKind(detectEnv());
		return contactMessage({
			subject: t(`contact.mail.subject.${topic}`),
			hello: t("contact.mail.hello"),
			about: t(`contact.mail.about.${topic}`),
			language:
				topic === "language"
					? {
							line:
								wanted.trim() === ""
									? t("contact.mail.languageBlank")
									: t("contact.mail.language", { language: wanted.trim() }),
							help: canHelp ? t("contact.mail.help") : undefined,
						}
					: undefined,
			message,
			placeholder: t("contact.mail.placeholder"),
			details: withDetails
				? {
						heading: t("contact.mail.details"),
						lines: [
							t("contact.mail.version", { version: packageJson.version }),
							t("contact.mail.system", { system: t(`contact.system.${system}`) }),
						],
					}
				: undefined,
			thanks: t("contact.mail.thanks"),
		});
	}, [t, topic, message, wanted, canHelp, withDetails]);

	return (
		<Dialog
			title={t("contact.dialogTitle")}
			onClose={onClose}
			className="plus-dialog"
			closeButton
		>
			<fieldset className="plus-pick contact-topics">
				<legend>{t("contact.topic.legend")}</legend>
				{CONTACT_TOPICS.map((value) => (
					<label key={value} className="plus-pick-row" htmlFor={`${id}-${value}`}>
						<input
							id={`${id}-${value}`}
							type="radio"
							name={`${id}-topic`}
							checked={topic === value}
							onChange={() => setTopic(value)}
						/>
						<span>{t(`contact.topic.${value}`)}</span>
					</label>
				))}
			</fieldset>

			{topic === "language" && (
				<div className="contact-field">
					<label className="text-label" htmlFor={`${id}-language`}>
						{t("contact.language.label")}
					</label>
					<input
						id={`${id}-language`}
						className="text-input"
						type="text"
						value={wanted}
						maxLength={60}
						placeholder={t("contact.language.placeholder")}
						autoComplete="off"
						onChange={(event) => setWanted(event.target.value)}
					/>
					<label className="plus-pick-row" htmlFor={`${id}-help`}>
						<input
							id={`${id}-help`}
							type="checkbox"
							checked={canHelp}
							onChange={(event) => setCanHelp(event.target.checked)}
						/>
						<span>{t("contact.language.help")}</span>
					</label>
				</div>
			)}

			<div className="contact-field">
				<label className="text-label" htmlFor={`${id}-message`}>
					{t("contact.message.label")}
				</label>
				<textarea
					id={`${id}-message`}
					className="text-input"
					rows={4}
					value={message}
					maxLength={2000}
					placeholder={t("contact.message.placeholder")}
					onChange={(event) => setMessage(event.target.value)}
				/>
			</div>

			<label className="plus-pick-row" htmlFor={`${id}-details`}>
				<input
					id={`${id}-details`}
					type="checkbox"
					checked={withDetails}
					aria-describedby={`${id}-details-hint`}
					onChange={(event) => setDetails(event.target.checked)}
				/>
				<span>{t("contact.details.label")}</span>
			</label>
			<p id={`${id}-details-hint`} className="text-hint">
				{t("contact.details.hint")}
			</p>

			<MailActions subject={email.subject} body={email.body} />
		</Dialog>
	);
}
