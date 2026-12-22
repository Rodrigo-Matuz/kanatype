/**
 * How searches compare text. Case, width and Latin accents are ignored ("cafe" finds "café"), but
 * Japanese marks are kept: が must not match か, so only the accent range U+0300 to U+036F is
 * folded away.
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
