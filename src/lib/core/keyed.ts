/**
 * Pairs each entry with a React key built from what identifies it, not from where it sits. Entries
 * that share an identity (two texts with one title, a card listed twice) get a count after it, so
 * every key is unique and an entry keeps its key when the list around it changes.
 */
export function keyed<T>(
	entries: readonly T[],
	identify: (entry: T) => string,
): { key: string; entry: T }[] {
	const seen = new Map<string, number>();
	return entries.map((entry) => {
		const id = identify(entry);
		const times = (seen.get(id) ?? 0) + 1;
		seen.set(id, times);
		return { key: times === 1 ? id : `${id}#${times}`, entry };
	});
}
