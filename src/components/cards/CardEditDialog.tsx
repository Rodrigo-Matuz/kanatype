import { type ComponentProps, useEffect, useId, useRef } from "react";
import CardForm from "@/components/cards/CardForm";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { CardRecord } from "@/lib/cards/library";
import { useModalShield } from "@/lib/shortcuts";

type Props = Omit<ComponentProps<typeof CardForm>, "editing" | "defaultDeck"> & {
	card: CardRecord;
};

const FOCUSABLE = "input, textarea, select, button:not(:disabled), summary, [href]";

/**
 * Changing a card happens in a window in front of the page, so it is plain that something opened
 * and where to look. Escape or a click outside closes it; focus stays inside until it closes and
 * then goes back to the button that opened it.
 */
export default function CardEditDialog({ card, onDone, ...form }: Props) {
	useModalShield();
	const { t } = useLanguage();
	const titleId = useId();
	const dialog = useRef<HTMLDivElement>(null);

	useEffect(() => {
		const opener = document.activeElement as HTMLElement | null;
		dialog.current?.querySelector<HTMLElement>("input")?.focus();
		return () => {
			if (opener?.isConnected) opener.focus();
		};
	}, []);

	return (
		<div
			className="dialog-backdrop"
			onPointerDown={(event) => {
				if (event.target === event.currentTarget) onDone();
			}}
		>
			<div
				ref={dialog}
				className="dialog-card dialog-wide"
				role="dialog"
				aria-modal="true"
				aria-labelledby={titleId}
				onKeyDown={(event) => {
					if (event.key === "Escape") {
						event.stopPropagation();
						onDone();
						return;
					}
					if (event.key !== "Tab") return;
					const items = [
						...(dialog.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []),
					].filter(
						(item) => item.offsetParent !== null || item === document.activeElement,
					);
					const first = items[0];
					const last = items[items.length - 1];
					if (!first || !last) return;
					if (event.shiftKey && document.activeElement === first) {
						event.preventDefault();
						last.focus();
					} else if (!event.shiftKey && document.activeElement === last) {
						event.preventDefault();
						first.focus();
					}
				}}
			>
				<h2 id={titleId}>{t("cards.form.editTitle")}</h2>
				<CardForm
					{...form}
					// A new form for each card, so its fields start from that card.
					key={card.id}
					defaultDeck=""
					editing={card}
					onDone={onDone}
				/>
			</div>
		</div>
	);
}
