import { useId, useMemo, useState } from "react";
import MailActions from "@/components/contact/MailActions";
import Dialog from "@/components/Dialog";
import { useLanguage } from "@/i18n/LanguageProvider";
import { interestMessage, PLUS_FEATURES, type PlusFeature } from "@/lib/plus/contact";

/**
 * A window to say "I'm interested": pick the ideas you like, then open a prepared email in your
 * own mail app. Nothing is sent by KanaType; the address appears only here, after the window opens.
 * Choosing "KanaType in my language" asks which language.
 */
export default function InterestDialog({ onClose }: { onClose: () => void }) {
	const { t } = useLanguage();
	const [chosen, setChosen] = useState<readonly PlusFeature[]>([]);
	const [wanted, setWanted] = useState("");
	const id = useId();
	const message = useMemo(() => {
		const idea = (feature: PlusFeature) => {
			const title = t(`plus.feature.${feature}.title`);
			if (feature !== "language") return title;
			return wanted.trim() === "" ? title : `${title}: ${wanted.trim()}`;
		};
		return interestMessage({
			subject: t("plus.mail.subject"),
			hello: t("plus.mail.hello"),
			interested: t("plus.mail.interested"),
			ideasLabel: t("plus.mail.ideas"),
			ideas: PLUS_FEATURES.filter((feature) => chosen.includes(feature)).map(idea),
			more: t("plus.mail.more"),
			thanks: t("plus.mail.thanks"),
		});
	}, [chosen, wanted, t]);

	return (
		<Dialog
			title={t("plus.interest.dialogTitle")}
			onClose={onClose}
			className="plus-dialog"
			closeButton
		>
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

			{chosen.includes("language") && (
				<div className="contact-field">
					<label className="text-label" htmlFor={`${id}-wanted`}>
						{t("plus.interest.language.label")}
					</label>
					<input
						id={`${id}-wanted`}
						className="text-input"
						type="text"
						value={wanted}
						maxLength={60}
						placeholder={t("contact.language.placeholder")}
						autoComplete="off"
						onChange={(event) => setWanted(event.target.value)}
					/>
				</div>
			)}

			<MailActions subject={message.subject} body={message.body} />
		</Dialog>
	);
}
