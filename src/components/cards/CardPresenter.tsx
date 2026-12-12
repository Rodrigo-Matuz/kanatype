import { ChevronLeft, ChevronRight } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useKeyboardHints } from "@/hooks/useKeyboardHints";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type CardRecord, deckKey } from "@/lib/cards/library";
import { hasModifier, isComposing, isTypingTarget, useShortcut } from "@/lib/shortcuts";

type Props = { cards: readonly CardRecord[] };

/**
 * Looking through cards, or showing them to someone: one card at a time in large type. Tap the
 * card to show or hide its answer; the buttons and the arrow keys move between cards. Nothing
 * here changes a card or how well it is known.
 */
export default function CardPresenter({ cards }: Props) {
	const { language, t, tr } = useLanguage();
	const hints = useKeyboardHints();
	const id = useId();
	const [index, setIndex] = useState(0);
	const [revealed, setRevealed] = useState(false);
	const total = cards.length;
	const at = Math.min(index, Math.max(0, total - 1));
	const card = cards[at];

	const go = (step: number) => {
		if (total === 0) return;
		setIndex((at + step + total) % total);
		setRevealed(false);
	};

	useShortcut(
		(event) => {
			if (isComposing(event) || hasModifier(event) || isTypingTarget(event.target)) return;
			if (event.key === "ArrowRight") {
				event.preventDefault();
				go(1);
				return true;
			}
			if (event.key === "ArrowLeft") {
				event.preventDefault();
				go(-1);
				return true;
			}
		},
		{ layer: "page" },
		total > 1,
	);

	if (!card) return null;
	const number = (n: number) => n.toLocaleString(language);
	return (
		<section className="present" aria-label={t("cards.mode.present")}>
			<p className="present-progress" aria-live="polite">
				{t("cards.present.label", { n: number(at + 1), total: number(total) })}
			</p>
			<button
				type="button"
				className="present-card"
				aria-expanded={revealed}
				aria-controls={`${id}-answer`}
				onClick={() => setRevealed((shown) => !shown)}
			>
				{card.deck.length > 0 && (
					<span className="present-folder">
						{deckKey(card.deck).split("::").join(" › ")}
					</span>
				)}
				<span className="present-front" lang="ja">
					{card.front}
				</span>
				<span id={`${id}-answer`} className="present-answer" aria-live="polite">
					{revealed ? (
						card.answers.length > 0 ? (
							<span lang="ja">{card.answers.join("  ·  ")}</span>
						) : (
							<span className="present-muted">{t("cards.present.noAnswer")}</span>
						)
					) : (
						<span className="present-muted">{t("cards.present.tap")}</span>
					)}
				</span>
			</button>
			{total > 1 && (
				<div className="present-nav">
					<Button type="button" variant="outline" onClick={() => go(-1)}>
						<ChevronLeft aria-hidden="true" size={18} />
						{t("cards.present.previous")}
					</Button>
					<Button type="button" variant="outline" onClick={() => go(1)}>
						{t("cards.present.next")}
						<ChevronRight aria-hidden="true" size={18} />
					</Button>
				</div>
			)}
			{hints && total > 1 && (
				<p className="text-hint present-keys">{tr("cards.present.keys")}</p>
			)}
		</section>
	);
}
