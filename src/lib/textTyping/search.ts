/**
 * Searching the learner's texts: every word typed has to be found, in the title or in the text.
 * Text is compared as `lib/core/search.ts` folds it.
 */
import { foldForSearch, queryTerms } from "@/lib/core/search";

export { foldForSearch, queryTerms };

/** Whether every term appears in the title or the content. No terms matches everything. */
export function textMatches(title: string, content: string, terms: readonly string[]): boolean {
	if (terms.length === 0) return true;
	const haystack = `${foldForSearch(title)}\n${foldForSearch(content)}`;
	return terms.every((term) => haystack.includes(term));
}
