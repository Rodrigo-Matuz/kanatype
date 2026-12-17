import { Trash2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type DeckSummary, deckKey } from "@/lib/cards/library";

type Props = {
	decks: readonly DeckSummary[];
	total: number;
	/** The deck being looked at; null = every card. */
	selected: readonly string[] | null;
	onSelect: (path: readonly string[] | null) => void;
	onDelete: (path: readonly string[]) => void;
};

/** The decks as an indented list: Deck::Subdeck shows as a deck with a deck inside it. */
export default function DeckList({ decks, total, selected, onSelect, onDelete }: Props) {
	const { t } = useLanguage();
	const [deleting, setDeleting] = useState<string | null>(null);
	const current = selected === null ? null : deckKey(selected);

	return (
		<ul className="deck-list">
			<li>
				<button
					type="button"
					className="deck-pick"
					aria-pressed={current === null}
					onClick={() => onSelect(null)}
				>
					<span>{t("cards.decks.all")}</span>
					<span className="deck-count">{total}</span>
				</button>
			</li>
			{decks.map((deck) => {
				const key = deckKey(deck.path);
				const name = deck.path[deck.path.length - 1];
				return (
					<li key={key} style={{ paddingLeft: `${(deck.path.length - 1) * 18}px` }}>
						<div
							className="deck-line"
							data-confirming={deleting === key ? "" : undefined}
						>
							<button
								type="button"
								className="deck-pick"
								aria-pressed={current === key}
								onClick={() => onSelect(deck.path)}
							>
								<span>{name}</span>
								<span className="deck-count">{deck.total}</span>
							</button>
							{deleting === key ? (
								<span className="deck-ask">
									<span className="text-ask">
										{t("cards.decks.deleteAsk", { count: deck.total })}
									</span>
									<Button
										type="button"
										size="sm"
										variant="default"
										onClick={() => {
											setDeleting(null);
											onDelete(deck.path);
										}}
									>
										{t("cards.decks.deleteYes")}
									</Button>
									<Button
										type="button"
										size="sm"
										variant="outline"
										onClick={() => setDeleting(null)}
									>
										{t("cards.decks.deleteNo")}
									</Button>
								</span>
							) : (
								<Button
									type="button"
									size="sm"
									variant="danger-ghost"
									className="icon-action"
									title={t("cards.decks.deleteShort")}
									aria-label={t("cards.decks.delete", { name })}
									onClick={() => setDeleting(key)}
								>
									<Trash2 aria-hidden="true" size={16} />
									<span className="action-label">
										{t("cards.decks.deleteShort")}
									</span>
								</Button>
							)}
						</div>
					</li>
				);
			})}
		</ul>
	);
}
