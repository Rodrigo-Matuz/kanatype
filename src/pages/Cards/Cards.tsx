import { Brain, ListPlus, Pencil, Play, Plus, Presentation, Search, Trash2, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import CardEditDialog from "@/components/cards/CardEditDialog";
import CardImport from "@/components/cards/CardImport";
import CardList from "@/components/cards/CardList";
import CardPresenter from "@/components/cards/CardPresenter";
import CardReview from "@/components/cards/CardReview";
import CardSearch from "@/components/cards/CardSearch";
import CardsEmpty from "@/components/cards/CardsEmpty";
import DeckList from "@/components/cards/DeckList";
import FolderSelect from "@/components/cards/FolderSelect";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import StartAction from "@/components/practice/StartActions";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { Toast, useToast } from "@/components/ui/toast";
import { useCardSearch } from "@/hooks/storage/useCardSearch";
import { useCardServices } from "@/hooks/storage/useCardServices";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	type CardRecord,
	type CardUsage,
	type DeckSummary,
	deckKey,
	MAX_LIBRARY_CARDS,
} from "@/lib/cards/library";
import { recordHistory, usePreference } from "@/lib/core/preferences";
import { onLibraryChanged } from "@/lib/storage/changes";

type Mode = "revise" | "present" | "edit";

/**
 * Your own cards, in three modes: Revise (a session), Presentation (read-only, one card at a
 * time) and Edition (add, edit, delete, folders, many at once). Opens on Presentation.
 */
export default function CardsPage() {
	const { language, t } = useLanguage();
	const navigate = useNavigate();
	const services = useCardServices();
	const { toast, show } = useToast();
	const library = services.state === "ready" ? services.library : null;
	const reviews = services.state === "ready" ? services.reviews : null;
	const [mode, setMode] = useState<Mode>("present");
	const [reviewing, setReviewing] = useState(false);
	const [cards, setCards] = useState<CardRecord[]>([]);
	const [decks, setDecks] = useState<DeckSummary[]>([]);
	const [usage, setUsage] = useState<CardUsage>({ count: 0, bytes: 0 });
	const [loaded, setLoaded] = useState(false);
	const [selected, setSelected] = useState<readonly string[] | null>(null);
	const [editing, setEditing] = useState<CardRecord | null>(null);
	/** The window open in front of the Edition tab: one card at a time, or many at once. */
	const [panel, setPanel] = useState<"add" | "many" | null>(null);
	const [version, setVersion] = useState(0);
	const [deletingAll, setDeletingAll] = useState(false);
	const [recording] = usePreference(recordHistory);
	const changed = useCallback(() => setVersion((n) => n + 1), []);
	// An AI assistant may add, edit or delete cards while this page is open.
	useEffect(() => onLibraryChanged(changed), [changed]);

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
				setLoaded(true);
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
	const search = useCardSearch(cards, visible);
	const deckNames = useMemo(() => decks.map((deck) => deckKey(deck.path)), [decks]);
	const number = (n: number) => n.toLocaleString(language);
	const ready = (count: number) =>
		count === 1
			? t("cards.revise.readyOne")
			: t("cards.revise.ready", { count: number(count) });

	const switchTo = (next: Mode) => {
		setMode(next);
		setReviewing(false);
		setEditing(null);
		setPanel(null);
	};

	return (
		<div className="app-shell settings-shell friendly">
			<Header mode="cards" />
			<PageMain
				className="settings-main text-main cards-main"
				data-reviewing={reviewing || undefined}
				data-has-cards={cards.length > 0 || undefined}
			>
				{!reviewing && <StartAction kind="type" onClick={() => navigate("/text")} />}

				{!reviewing && (
					<div className="settings-intro">
						<p className="eyebrow">{t("cards.eyebrow")}</p>
						<Headline>{t("cards.title")}</Headline>
						<p>{t("cards.intro")}</p>
					</div>
				)}

				{services.state === "loading" && <p className="text-hint">{t("cards.loading")}</p>}
				{services.state === "unavailable" && (
					<output className="text-hint">
						{t("cards.unavailable")}{" "}
						<Link to="/settings/data">{t("text.library.details")}</Link>
					</output>
				)}

				{library && (
					<>
						<SegmentedControl
							className="cards-modes"
							legendClassName="sr-only"
							legend={t("cards.mode.label")}
							value={mode}
							onChange={switchTo}
							options={[
								{
									value: "revise",
									label: (
										<>
											<Brain aria-hidden="true" size={18} />
											{t("cards.mode.revise")}
										</>
									),
								},
								{
									value: "present",
									label: (
										<>
											<Presentation aria-hidden="true" size={18} />
											{t("cards.mode.present")}
										</>
									),
								},
								{
									value: "edit",
									label: (
										<>
											<Pencil aria-hidden="true" size={18} />
											{t("cards.mode.edit")}
										</>
									),
								},
							]}
						/>

						{mode !== "edit" && loaded && cards.length === 0 && (
							<CardsEmpty
								library={library}
								onAddOwn={() => {
									switchTo("edit");
									setPanel("add");
								}}
								onChanged={changed}
								notify={show}
							/>
						)}

						{mode === "present" && cards.length > 0 && (
							<>
								<FolderSelect
									decks={decks}
									total={cards.length}
									selected={selected}
									onSelect={setSelected}
								/>
								<CardPresenter
									key={selected ? deckKey(selected) : ""}
									cards={visible}
								/>
							</>
						)}

						{mode === "revise" && cards.length > 0 && !reviewing && (
							<section className="revise-prep" aria-labelledby="cards-revise">
								<h2 id="cards-revise">{ready(visible.length)}</h2>
								<p className="text-hint">{t("cards.revise.intro")}</p>
								<div className="revise-row">
									<FolderSelect
										decks={decks}
										total={cards.length}
										selected={selected}
										onSelect={setSelected}
									/>
									<Button
										type="button"
										variant="default"
										className="revise-start"
										disabled={visible.length === 0}
										onClick={() => setReviewing(true)}
									>
										<Play aria-hidden="true" size={20} />
										{t("cards.review.start")}
									</Button>
								</div>
							</section>
						)}

						{mode === "revise" && reviewing && loaded && cards.length > 0 && (
							<CardReview
								cards={visible}
								library={library}
								reviews={reviews}
								recording={recording}
								onExit={() => {
									setReviewing(false);
									setMode("present");
									changed();
								}}
							/>
						)}

						{mode === "edit" && (
							<>
								<div className="edit-actions">
									<Button
										type="button"
										variant="default"
										onClick={() => setPanel("add")}
									>
										<Plus aria-hidden="true" size={18} />
										{t("cards.form.title")}
									</Button>
									<Button
										type="button"
										variant="outline"
										onClick={() => setPanel("many")}
									>
										<ListPlus aria-hidden="true" size={18} />
										{t("cards.import.title")}
									</Button>
								</div>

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
												if (
													selected &&
													deckKey(selected).startsWith(deckKey(path))
												)
													setSelected(null);
												changed();
											});
										}}
									/>
								</section>

								<section className="text-section" aria-labelledby="cards-list">
									<h2 id="cards-list">
										{selected ? selected.join(" › ") : t("cards.decks.all")}
										<span className="deck-count">
											{" "}
											{search.active
												? t("cards.search.count", {
														found: number(search.found.length),
														total: number(visible.length),
													})
												: visible.length}
										</span>
									</h2>
									<CardSearch search={search} />
									{search.active && search.found.length === 0 ? (
										<div className="card-search-note">
											<output className="text-hint">
												{t("cards.search.none", {
													query: [
														search.query.trim(),
														search.tag && `#${search.tag}`,
													]
														.filter(Boolean)
														.join(" "),
												})}
											</output>
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={search.clear}
											>
												<X aria-hidden="true" size={16} />{" "}
												{t("cards.search.clear")}
											</Button>
										</div>
									) : (
										<CardList
											cards={search.found}
											library={library}
											resetKey={search.key}
											onEdit={(card) => setEditing(card)}
											onChanged={changed}
										/>
									)}
									{selected && search.active && search.elsewhere > 0 && (
										<div className="card-search-note">
											<output className="text-hint">
												{t("cards.search.elsewhere", {
													count: search.elsewhere,
												})}
											</output>
											<Button
												type="button"
												variant="outline"
												size="sm"
												onClick={() => setSelected(null)}
											>
												<Search aria-hidden="true" size={16} />{" "}
												{t("cards.search.everywhere")}
											</Button>
										</div>
									)}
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
													variant="danger"
													onClick={() => setDeletingAll(true)}
												>
													<Trash2 aria-hidden="true" size={16} />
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

								{editing && (
									<CardEditDialog
										card={editing}
										library={library}
										deckNames={deckNames}
										notify={show}
										onCancel={() => setEditing(null)}
										onDone={() => {
											setEditing(null);
											changed();
										}}
									/>
								)}
								{panel === "add" && (
									<CardEditDialog
										card={null}
										library={library}
										deckNames={deckNames}
										defaultDeck={selected ? deckKey(selected) : ""}
										notify={show}
										onCancel={() => setPanel(null)}
										onDone={changed}
									/>
								)}
								{panel === "many" && (
									<CardImport
										library={library}
										onChanged={changed}
										onClose={() => setPanel(null)}
										notify={show}
									/>
								)}
							</>
						)}

						{services.state === "ready" && !services.persistent && (
							<p className="text-note">{t("cards.browser")}</p>
						)}
					</>
				)}
			</PageMain>
			<Toast toast={toast} />
			<ScrollToTop />
		</div>
	);
}
