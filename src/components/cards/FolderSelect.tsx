import { useId } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type DeckSummary, deckKey } from "@/lib/cards/library";

type Props = {
	decks: readonly DeckSummary[];
	total: number;
	selected: readonly string[] | null;
	onSelect: (path: readonly string[] | null) => void;
};

/** Which folder to look at or revise; hidden until there is a folder to choose. */
export default function FolderSelect({ decks, total, selected, onSelect }: Props) {
	const { language, t } = useLanguage();
	const id = useId();
	if (decks.length === 0) return null;
	const number = (n: number) => n.toLocaleString(language);
	const current = selected === null ? "" : deckKey(selected);
	return (
		<div className="folder-select">
			<label className="text-label" htmlFor={id}>
				{t("cards.folder.label")}
			</label>
			<select
				id={id}
				className="text-input"
				value={current}
				onChange={(event) => {
					const key = event.target.value;
					onSelect(
						key === ""
							? null
							: (decks.find((deck) => deckKey(deck.path) === key)?.path ?? null),
					);
				}}
			>
				<option value="">
					{t("cards.decks.all")} ({number(total)})
				</option>
				{decks.map((deck) => (
					<option key={deckKey(deck.path)} value={deckKey(deck.path)}>
						{deck.path.join(" › ")} ({number(deck.total)})
					</option>
				))}
			</select>
		</div>
	);
}
