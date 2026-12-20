import type { ComponentProps } from "react";
import CardForm from "@/components/cards/CardForm";
import Dialog from "@/components/dialog/Dialog";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { CardRecord } from "@/lib/cards/library";

type Props = Omit<ComponentProps<typeof CardForm>, "editing" | "defaultDeck"> & {
	/** The card being changed, or null to add new ones. */
	card: CardRecord | null;
	defaultDeck?: string;
};

/**
 * Adding or changing a card happens in a window in front of the page. Changing closes it once the
 * card is saved; adding keeps it open for the next card, until "Done".
 */
export default function CardEditDialog({ card, onCancel, defaultDeck = "", ...form }: Props) {
	const { t } = useLanguage();
	return (
		<Dialog
			title={t(card ? "cards.form.editTitle" : "cards.form.title")}
			onClose={() => onCancel?.()}
		>
			<CardForm
				{...form}
				// A new form for each card, so its fields start from that card.
				key={card?.id ?? "new"}
				defaultDeck={defaultDeck}
				editing={card}
				onCancel={onCancel}
			/>
		</Dialog>
	);
}
