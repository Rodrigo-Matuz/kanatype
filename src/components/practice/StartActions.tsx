import { Layers, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";

type Props = {
	/** The other page's way in: revising your cards, or typing a text. */
	kind: "revise" | "type";
	/** How many cards there are, to say so on the Revise button; null while unknown. */
	cardCount?: number | null;
	onClick: () => void;
};

/**
 * One large way in to the other half of the app, the first thing on the Cards and Text pages:
 * the Cards page offers "Type a text", the Text page offers "Revise cards". Always enabled: with
 * no cards yet, revising simply opens the Cards page, where the first step is waiting.
 */
export default function StartAction({ kind, cardCount = null, onClick }: Props) {
	const { language, t } = useLanguage();
	const Icon = kind === "revise" ? Layers : Type;
	const sub =
		kind === "type"
			? t("start.typeSub")
			: cardCount === null
				? "\u00a0"
				: cardCount === 0
					? t("start.reviseNone")
					: cardCount === 1
						? t("start.reviseReadyOne")
						: t("start.reviseReady", { count: cardCount.toLocaleString(language) });
	return (
		<section className="start-actions" aria-label={t("start.label")}>
			<Button type="button" variant="default" className="start-action" onClick={onClick}>
				<Icon aria-hidden="true" size={26} />
				<span className="start-action-copy">
					<span className="start-action-title">
						{t(kind === "revise" ? "start.revise" : "start.type")}
					</span>
					<span className="start-action-sub">{sub}</span>
				</span>
			</Button>
		</section>
	);
}
