import { Search, X } from "lucide-react";
import { useId, useRef } from "react";
import type { CardSearchState } from "@/hooks/storage/useCardSearch";
import { useLanguage } from "@/i18n/LanguageProvider";

/** The search box and the label filter above the list of cards. */
export default function CardSearch({ search }: { search: CardSearchState }) {
	const { t } = useLanguage();
	const id = useId();
	const input = useRef<HTMLInputElement>(null);
	if (!search.shown) return null;
	return (
		<div className="card-search">
			<label className="sr-only" htmlFor={id}>
				{t("cards.search.label")}
			</label>
			<div className="text-search-field">
				<Search aria-hidden="true" size={18} />
				<input
					ref={input}
					id={id}
					className="text-input"
					type="search"
					value={search.query}
					placeholder={t("cards.search.placeholder")}
					autoComplete="off"
					spellCheck={false}
					onChange={(event) => search.setQuery(event.target.value)}
					onKeyDown={(event) => {
						if (event.key !== "Escape" || search.query === "") return;
						event.preventDefault();
						search.setQuery("");
					}}
				/>
				{search.query !== "" && (
					<button
						type="button"
						className="card-search-clear"
						aria-label={t("cards.search.clear")}
						title={t("cards.search.clear")}
						onClick={() => {
							search.setQuery("");
							input.current?.focus();
						}}
					>
						<X aria-hidden="true" size={18} />
					</button>
				)}
			</div>
			{search.tags.length > 0 && (
				<select
					className="setting-select"
					aria-label={t("cards.search.tag")}
					value={search.tag}
					onChange={(event) => search.setTag(event.target.value)}
				>
					<option value="">{t("cards.search.allTags")}</option>
					{search.tags.map((tag) => (
						<option key={tag} value={tag}>
							#{tag}
						</option>
					))}
				</select>
			)}
		</div>
	);
}
