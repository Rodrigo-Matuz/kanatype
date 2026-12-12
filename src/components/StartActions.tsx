import { Layers, Type } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";

type Props = {
	/** How many cards are ready to revise; null while they are still loading. */
	cardCount: number | null;
	onRevise: () => void;
	onType: () => void;
};

/**
 * The first thing on the Cards and Text pages: two large ways to start, so nobody has to read
 * anything to begin. Revising needs at least one card.
 */
export default function StartActions({ cardCount, onRevise, onType }: Props) {
	const { language, t } = useLanguage();
	const ready =
		cardCount === null
			? "\u00a0"
			: cardCount === 0
				? t("start.reviseNone")
				: cardCount === 1
					? t("start.reviseReadyOne")
					: t("start.reviseReady", { count: cardCount.toLocaleString(language) });

	return (
		<section className="start-actions" aria-label={t("start.label")}>
			<Button
				type="button"
				variant="default"
				className="start-action"
				disabled={!cardCount}
				onClick={onRevise}
			>
				<Layers aria-hidden="true" size={26} />
				<span className="start-action-copy">
					<span className="start-action-title">{t("start.revise")}</span>
					<span className="start-action-sub">{ready}</span>
				</span>
			</Button>
			<Button type="button" variant="default" className="start-action" onClick={onType}>
				<Type aria-hidden="true" size={26} />
				<span className="start-action-copy">
					<span className="start-action-title">{t("start.type")}</span>
					<span className="start-action-sub">{t("start.typeSub")}</span>
				</span>
			</Button>
		</section>
	);
}
