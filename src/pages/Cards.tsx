import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import CardForm from "@/components/cards/CardForm";
import CardImport from "@/components/cards/CardImport";
import CardList from "@/components/cards/CardList";
import CardReview from "@/components/cards/CardReview";
import DeckList from "@/components/cards/DeckList";
import Header from "@/components/Header";
import { ScrollToTop } from "@/components/ScrollToTop";
import { Button } from "@/components/ui/button";
import { Toast, useToast } from "@/components/ui/toast";
import { useCardServices } from "@/hooks/useCardServices";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	type CardRecord,
	type CardUsage,
	type DeckSummary,
	deckKey,
	MAX_LIBRARY_CARDS,
} from "@/lib/cards/library";
import { recordHistory, usePreference } from "@/lib/preferences";

/** Your own cards: decks, adding and editing cards, and (soon) reviewing them. */
export default function CardsPage() {
	const { language, t } = useLanguage();
	const services = useCardServices();
	const { toast, show } = useToast();
	const library = services.state === "ready" ? services.library : null;
	const [cards, setCards] = useState<CardRecord[]>([]);
	const [decks, setDecks] = useState<DeckSummary[]>([]);
	const [usage, setUsage] = useState<CardUsage>({ count: 0, bytes: 0 });
	const [selected, setSelected] = useState<readonly string[] | null>(null);
	const [editing, setEditing] = useState<CardRecord | null>(null);
	const [version, setVersion] = useState(0);
	const [reviewing, setReviewing] = useState(false);
	const [deletingAll, setDeletingAll] = useState(false);
	const [recording] = usePreference(recordHistory);
	const changed = useCallback(() => setVersion((n) => n + 1), []);

	// biome-ignore lint/correctness/useExhaustiveDependencies: version is the reload trigger
	useEffect(() => {
		if (!library) return;
		let cancelled = false;
		void Promise.all([library.list(), library.decks(), library.usage()]).then(
			([list, deckList, use]) => {
				if (cancelled) return;
				setCards(list);
				setDecks(deckList);
				setUsage(use);
			},
		);
		return () => {
			cancelled = true;
		};
	}, [library, version]);

	const visible = useMemo(() => {
		if (selected === null) return cards;
		const key = deckKey(selected);
		return cards.filter((card) => {
			const own = deckKey(card.deck);
			return own === key || own.startsWith(`${key}::`);
		});
	}, [cards, selected]);
	const deckNames = useMemo(() => decks.map((deck) => deckKey(deck.path)), [decks]);

	return (
		<div className="app-shell settings-shell">
			<Header mode="cards" />
			<main className="settings-main text-main cards-main">
				<div className="settings-intro">
					<p className="eyebrow">{t("cards.eyebrow")}</p>
					<h1>{t("cards.title")}</h1>
					<p>{t("cards.intro")}</p>
				</div>

				{services.state === "loading" && <p className="text-hint">{t("cards.loading")}</p>}
				{services.state === "unavailable" && (
					<output className="text-hint">
						{t("cards.unavailable")}{" "}
						<Link to="/settings/data">{t("text.library.details")}</Link>
					</output>
				)}

				{library && reviewing && (
					<CardReview
						cards={visible}
						library={library}
						recording={recording}
						onExit={() => {
							setReviewing(false);
							changed();
						}}
					/>
				)}

				{library && !reviewing && (
					<>
						{services.state === "ready" && !services.persistent && (
							<p className="text-note">{t("cards.browser")}</p>
						)}

						<section className="text-section" aria-labelledby="cards-add">
							<h2 id="cards-add">
								{t(editing ? "cards.form.editTitle" : "cards.form.title")}
							</h2>
							<CardForm
								// A new form for each card being edited, so its fields start from that card.
								key={editing?.id ?? "new"}
								library={library}
								deckNames={deckNames}
								defaultDeck={selected ? deckKey(selected) : ""}
								editing={editing}
								onDone={() => {
									setEditing(null);
									changed();
								}}
								notify={show}
							/>
						</section>

						<CardImport
							library={library}
							empty={cards.length === 0}
							onChanged={changed}
							notify={show}
						/>

						<section className="text-section" aria-labelledby="cards-decks">
							<h2 id="cards-decks">{t("cards.decks.title")}</h2>
							{decks.length === 0 ? (
								<p className="text-hint">{t("cards.decks.empty")}</p>
							) : null}
							<DeckList
								decks={decks}
								total={cards.length}
								selected={selected}
								onSelect={setSelected}
								onDelete={(path) => {
									void library.removeDeck(path).then((count) => {
										show(t("cards.decks.deleted", { count }));
										if (selected && deckKey(selected).startsWith(deckKey(path)))
											setSelected(null);
										changed();
									});
								}}
							/>
						</section>

						<section className="text-section" aria-labelledby="cards-list">
							<h2 id="cards-list">
								{selected ? selected.join(" › ") : t("cards.decks.all")}
								<span className="deck-count"> {visible.length}</span>
							</h2>
							{visible.length > 0 && (
								<Button
									type="button"
									variant="default"
									onClick={() => setReviewing(true)}
								>
									{t("cards.review.start")}
								</Button>
							)}
							<CardList
								cards={visible}
								library={library}
								onEdit={(card) => setEditing(card)}
								onChanged={changed}
							/>
							{cards.length > 0 &&
								(deletingAll ? (
									<div className="text-actions">
										<span className="text-ask">
											{t("cards.all.ask", { count: cards.length })}
										</span>
										<Button
											type="button"
											size="sm"
											variant="default"
											onClick={() => {
												void library.removeAll().then(() => {
													setDeletingAll(false);
													setSelected(null);
													show(t("cards.all.done"));
													changed();
												});
											}}
										>
											{t("cards.all.yes")}
										</Button>
										<Button
											type="button"
											size="sm"
											variant="outline"
											onClick={() => setDeletingAll(false)}
										>
											{t("cards.all.no")}
										</Button>
									</div>
								) : (
									<div className="text-actions">
										<Button
											type="button"
											size="sm"
											variant="outline"
											onClick={() => setDeletingAll(true)}
										>
											{t("cards.all.delete")}
										</Button>
									</div>
								))}
							<p className="text-hint">
								{t("cards.usage", {
									count: usage.count.toLocaleString(language),
									maxCount: MAX_LIBRARY_CARDS.toLocaleString(language),
								})}
							</p>
						</section>
					</>
				)}
			</main>
			<Toast toast={toast} />
			<ScrollToTop />
		</div>
	);
}
