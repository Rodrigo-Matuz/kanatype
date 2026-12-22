import { type CardRecord, deckKey } from "@/lib/cards/library";
import { foldForSearch } from "@/lib/core/search";

/** Everything a card can be found by, folded once so typing stays quick in a large library. */
export function cardHaystack(card: CardRecord): string {
	return foldForSearch(
		[
			card.front,
			...card.answers,
			deckKey(card.deck).split("::").join(" "),
			...card.tags.map((tag) => `#${tag}`),
		].join("\n"),
	);
}

/** Whether every term is in the card, and it has the label asked for (if one is). */
export function cardMatches(
	card: CardRecord,
	haystack: string,
	terms: readonly string[],
	tag: string,
): boolean {
	return (
		(tag === "" || card.tags.includes(tag)) && terms.every((term) => haystack.includes(term))
	);
}

/** The labels in use, in reading order. */
export function cardTags(cards: readonly CardRecord[]): string[] {
	return [...new Set(cards.flatMap((card) => card.tags))].sort((a, b) => a.localeCompare(b));
}
