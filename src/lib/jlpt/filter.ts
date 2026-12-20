/** A JLPT level as a number: 5 is N5, the easiest, and 1 is N1, the hardest. */
export type JLPTLevel = 1 | 2 | 3 | 4 | 5;
/**
 * Whether a level filter keeps only that level ("exact") or that level and the easier ones
 * ("through").
 */
export type JLPTScope = "through" | "exact";

/**
 * The items of a JLPT level, in their order. With scope "exact" only that level; with "through"
 * that level and the easier ones (a higher number is easier, so level 3 keeps 3, 4 and 5). Items
 * with no level are dropped.
 */
export function filterKanjiByLevel<T extends { jlptLevel: JLPTLevel | null }>(
	items: readonly T[],
	level: JLPTLevel,
	scope: JLPTScope,
): T[] {
	return items.filter(
		(item) =>
			item.jlptLevel !== null &&
			(scope === "exact" ? item.jlptLevel === level : item.jlptLevel >= level),
	);
}
