import { useDeferredValue, useMemo, useState } from "react";
import type { CardRecord } from "@/lib/cards/library";
import { cardHaystack, cardMatches, cardTags } from "@/lib/cards/search";
import { queryTerms } from "@/lib/core/search";

/** A library this small is read at a glance: no search box yet. */
export const CARD_SEARCH_FROM = 6;

/**
 * The search of the Edition tab: the words typed and the label picked, and the cards of the folder
 * on screen that match them. Nothing is stored.
 */
export function useCardSearch(cards: readonly CardRecord[], inFolder: readonly CardRecord[]) {
	const [query, setQuery] = useState("");
	const [chosenTag, setTag] = useState("");
	const haystacks = useMemo(
		() => new Map(cards.map((card) => [card.id, cardHaystack(card)])),
		[cards],
	);
	const tags = useMemo(() => cardTags(cards), [cards]);
	const shown = cards.length >= CARD_SEARCH_FROM;
	// A label whose last card was deleted stops filtering.
	const tag = shown && tags.includes(chosenTag) ? chosenTag : "";
	const deferred = useDeferredValue(query);
	const words = shown ? deferred : "";
	const { found, elsewhere } = useMemo(() => {
		const terms = queryTerms(words);
		if (terms.length === 0 && tag === "") return { found: inFolder, elsewhere: 0 };
		const match = (card: CardRecord) =>
			cardMatches(card, haystacks.get(card.id) ?? "", terms, tag);
		const found = inFolder.filter(match);
		return { found, elsewhere: cards.filter(match).length - found.length };
	}, [cards, inFolder, haystacks, words, tag]);

	return {
		shown,
		query,
		setQuery,
		tag,
		setTag,
		tags,
		active: words.trim() !== "" || tag !== "",
		/** Changes with the search, so the list starts from its first page again. */
		key: `${words}|${tag}`,
		found,
		elsewhere,
		clear() {
			setQuery("");
			setTag("");
		},
	};
}

export type CardSearchState = ReturnType<typeof useCardSearch>;
