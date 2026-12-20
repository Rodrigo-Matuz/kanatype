/** Trims and lower-cases a typed answer for comparison. */
export function normalizeAnswer(answer: string): string {
	return answer.trim().toLowerCase();
}

// Dictionary glosses can contain accents or older Portuguese spellings (e.g. "idéia").
// Keep romaji checking strict; apply this only to meanings and meaning searches.
/**
 * Like `normalizeAnswer`, and also removes accents (combining marks left after NFD decomposition).
 */
export function normalizeMeaningAnswer(answer: string): string {
	return normalizeAnswer(answer).normalize("NFD").replace(/\p{M}/gu, "");
}
