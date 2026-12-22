import { Pencil, Trash2 } from "lucide-react";
import { useState } from "react";
import { Presence, Reveal } from "@/components/motion/Reveal";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { isSimple } from "@/lib/cards/grade";
import { type CardRecord, deckKey } from "@/lib/cards/library";

type Props = {
	cards: readonly CardRecord[];
	library: { remove: (id: string) => Promise<boolean> };
	onEdit: (card: CardRecord) => void;
	onChanged: () => void;
	/** When this changes (a new search), the list shows its first page again. */
	resetKey?: string;
};

/** How many cards are drawn at once; a deck of thousands stays quick to open. */
const PAGE = 100;

/** The cards of the deck being looked at, with edit and delete. */
export default function CardList({ cards, library, onEdit, onChanged, resetKey = "" }: Props) {
	const { t } = useLanguage();
	const [deleting, setDeleting] = useState<string | null>(null);
	const [page, setPage] = useState({ key: resetKey, shown: PAGE });
	const shown = page.key === resetKey ? page.shown : PAGE;

	if (cards.length === 0) return <p className="text-hint">{t("cards.list.empty")}</p>;
	return (
		<>
			<ul className="text-list card-list">
				<Presence tier="extra" mode="popLayout">
					{cards.slice(0, shown).map((card) => (
						<Reveal
							as="li"
							layout
							leaves
							key={card.id}
							className="text-row"
							data-confirming={deleting === card.id ? "" : undefined}
						>
							<div className="text-row-copy">
								<h3 lang="ja">{card.front}</h3>
								<p>
									{isSimple(card)
										? t("cards.list.simple")
										: card.answers.join(" | ")}
									{card.deck.length > 0 &&
										` · ${deckKey(card.deck).split("::").join(" › ")}`}
									{card.tags.length > 0 &&
										` · ${card.tags.map((tag) => `#${tag}`).join(" ")}`}
								</p>
							</div>
							{deleting === card.id ? (
								<div className="text-row-actions">
									<span className="text-ask">{t("cards.list.deleteAsk")}</span>
									<Button
										type="button"
										size="sm"
										variant="default"
										onClick={() => {
											void library.remove(card.id).then(() => {
												setDeleting(null);
												onChanged();
											});
										}}
									>
										{t("cards.list.deleteYes")}
									</Button>
									<Button
										type="button"
										size="sm"
										variant="outline"
										onClick={() => setDeleting(null)}
									>
										{t("cards.list.deleteNo")}
									</Button>
								</div>
							) : (
								<div className="text-row-actions">
									<Button
										type="button"
										size="sm"
										variant="outline"
										className="icon-action"
										title={t("cards.list.edit")}
										aria-label={t("cards.list.editLabel", {
											front: card.front,
										})}
										onClick={() => onEdit(card)}
									>
										<Pencil aria-hidden="true" size={16} />
										<span className="action-label">{t("cards.list.edit")}</span>
									</Button>
									<Button
										type="button"
										size="sm"
										variant="danger"
										className="icon-action"
										title={t("cards.list.delete")}
										aria-label={t("cards.list.deleteLabel", {
											front: card.front,
										})}
										onClick={() => setDeleting(card.id)}
									>
										<Trash2 aria-hidden="true" size={16} />
										<span className="action-label">
											{t("cards.list.delete")}
										</span>
									</Button>
								</div>
							)}
						</Reveal>
					))}
				</Presence>
			</ul>
			{cards.length > shown && (
				<Button
					type="button"
					variant="outline"
					onClick={() => setPage({ key: resetKey, shown: shown + PAGE })}
				>
					{t("cards.list.more", { count: cards.length - shown })}
				</Button>
			)}
		</>
	);
}
