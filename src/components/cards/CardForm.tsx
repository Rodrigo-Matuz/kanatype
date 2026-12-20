import { Plus, Save, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import type { Notify } from "@/components/ui/toast";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { CardLibrary } from "@/lib/cards/library";
import { type CardRecord, deckKey } from "@/lib/cards/library";
import { buildCard, type IssueCode } from "@/lib/cards/parse";

type Props = {
	library: CardLibrary;
	/** Deck names that exist, offered as suggestions. */
	deckNames: readonly string[];
	/** The deck to start new cards in (the one being looked at). */
	defaultDeck: string;
	/** A card being edited, or null for a new card. */
	editing: CardRecord | null;
	/** After a card was saved or added. */
	onDone: () => void;
	/** Shows a button that leaves without saving (Cancel when changing a card, Done when adding). */
	onCancel?: () => void;
	notify: Notify;
};

/** The translation key for the message that explains why a card could not be built. */
const issueKey = (code: IssueCode) => `cards.form.issue.${code}` as "cards.form.issue.emptyFront";

/** Adding a card by hand, or changing one: front, accepted answers, deck and tags. */
export default function CardForm({
	library,
	deckNames,
	defaultDeck,
	editing,
	onDone,
	onCancel,
	notify,
}: Props) {
	const { t } = useLanguage();
	const id = useId();
	const [front, setFront] = useState(editing?.front ?? "");
	const [answers, setAnswers] = useState(editing?.answers.join(" | ") ?? "");
	const [deck, setDeck] = useState(editing ? deckKey(editing.deck) : defaultDeck);
	const [tags, setTags] = useState(editing?.tags.join(" ") ?? "");
	const [busy, setBusy] = useState(false);
	const frontInput = useRef<HTMLInputElement>(null);

	const submit = async () => {
		if (busy) return;
		const built = buildCard({ front, answers, deck, tags });
		if ("issue" in built) {
			notify(t(issueKey(built.issue)), "error");
			return;
		}
		setBusy(true);
		try {
			if (editing) {
				const ok = await library.update(editing.id, built.card);
				notify(
					t(ok ? "cards.form.saved" : "cards.form.duplicate"),
					ok ? "success" : "error",
				);
				if (ok) onDone();
				return;
			}
			const result = await library.addMany([built.card]);
			if (result.added === 1) {
				notify(t("cards.form.added"));
				setFront("");
				setAnswers("");
				// Ready for the next card.
				frontInput.current?.focus();
				onDone();
			} else {
				notify(t(result.skipped > 0 ? "cards.form.full" : "cards.form.duplicate"), "error");
			}
		} finally {
			setBusy(false);
		}
	};

	return (
		<form
			className="text-form card-form"
			onSubmit={(event) => {
				event.preventDefault();
				void submit();
			}}
		>
			<label className="text-label" htmlFor={`${id}-front`}>
				{t("cards.form.front")}
			</label>
			<input
				id={`${id}-front`}
				ref={frontInput}
				className="text-input"
				value={front}
				maxLength={500}
				onChange={(event) => setFront(event.target.value)}
				autoComplete="off"
				placeholder={t("cards.form.frontPlaceholder")}
			/>
			<label className="text-label" htmlFor={`${id}-answers`}>
				{t("cards.form.answers")}
			</label>
			<input
				id={`${id}-answers`}
				className="text-input"
				value={answers}
				onChange={(event) => setAnswers(event.target.value)}
				autoComplete="off"
				aria-describedby={`${id}-answers-help`}
				placeholder={t("cards.form.answersPlaceholder")}
			/>
			<p className="text-hint" id={`${id}-answers-help`}>
				{t("cards.form.answersHelp")}
			</p>
			<details
				className="form-more"
				open={
					editing !== null && (editing.deck.length > 0 || editing.tags.length > 0)
						? true
						: undefined
				}
			>
				<summary>{t("cards.form.more")}</summary>
				<div className="form-more-body">
					<div className="card-form-row">
						<div>
							<label className="text-label" htmlFor={`${id}-deck`}>
								{t("cards.form.deck")}
							</label>
							<input
								id={`${id}-deck`}
								className="text-input"
								value={deck}
								list={`${id}-decks`}
								onChange={(event) => setDeck(event.target.value)}
								autoComplete="off"
								aria-describedby={`${id}-deck-help`}
								placeholder={t("cards.form.deckPlaceholder")}
							/>
							<datalist id={`${id}-decks`}>
								{deckNames.map((name) => (
									<option key={name} value={name} />
								))}
							</datalist>
						</div>
						<div>
							<label className="text-label" htmlFor={`${id}-tags`}>
								{t("cards.form.tags")}
							</label>
							<input
								id={`${id}-tags`}
								className="text-input"
								value={tags}
								onChange={(event) => setTags(event.target.value)}
								autoComplete="off"
								aria-describedby={`${id}-deck-help`}
								placeholder={t("cards.form.tagsPlaceholder")}
							/>
						</div>
					</div>
					<p className="text-hint" id={`${id}-deck-help`}>
						{t("cards.form.deckHelp")}
					</p>
				</div>
			</details>
			<div className="text-actions">
				<Button type="submit" variant="default" disabled={busy || front.trim() === ""}>
					{editing ? (
						<Save aria-hidden="true" size={16} />
					) : (
						<Plus aria-hidden="true" size={16} />
					)}
					{t(editing ? "cards.form.save" : "cards.form.add")}
				</Button>
				{onCancel && (
					<Button type="button" variant="outline" onClick={onCancel}>
						<X aria-hidden="true" size={16} />
						{t(editing ? "cards.form.cancel" : "cards.form.close")}
					</Button>
				)}
			</div>
		</form>
	);
}
