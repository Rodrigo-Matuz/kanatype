/**
 * Searching the learner's texts. Case, width and Latin accents are ignored ("cafe" finds "café"),
 * but Japanese marks are kept: が must not match か, so only the accent range U+0300 to U+036F is
 * folded away. Every word typed has to be found, in the title or in the text.
 */

const LATIN_ACCENTS = /[\u0300-\u036f]/g;

/** The text as it is compared: width and case folded, Latin accents removed. */
export function foldForSearch(text: string): string {
	return text
		.normalize("NFKC")
		.toLowerCase()
		.normalize("NFD")
		.replace(LATIN_ACCENTS, "")
		.normalize("NFC");
}

/** The words of a query, folded; empty when there is nothing to look for. */
export function queryTerms(query: string): string[] {
	return foldForSearch(query)
		.split(/\s+/)
		.filter((term) => term !== "");
}

/** Whether every term appears in the title or the content. No terms matches everything. */
export function textMatches(title: string, content: string, terms: readonly string[]): boolean {
	if (terms.length === 0) return true;
	const haystack = `${foldForSearch(title)}\n${foldForSearch(content)}`;
	return terms.every((term) => haystack.includes(term));
}
