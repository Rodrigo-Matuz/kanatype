import { Folder } from "lucide-react";
import { useId, useRef } from "react";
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
	// Picked with a pointer: the list is done, so the page's keys (arrows, Space) work again.
	const pointer = useRef(false);
	if (decks.length === 0) return null;
	const number = (n: number) => n.toLocaleString(language);
	const current = selected === null ? "" : deckKey(selected);
	return (
		<div className="folder-select">
			<label className="text-label" htmlFor={id}>
				{t("cards.folder.label")}
			</label>
			<div className="folder-select-field">
				<Folder aria-hidden="true" size={20} />
				<select
					id={id}
					className="text-input"
					value={current}
					onPointerDown={() => {
						pointer.current = true;
					}}
					onKeyDown={() => {
						pointer.current = false;
					}}
					onChange={(event) => {
						if (pointer.current) {
							pointer.current = false;
							event.currentTarget.blur();
						}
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
		</div>
	);
}
