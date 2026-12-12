/** How large the card text is shown while looking through or revising cards: five steps, normal in the middle. */
export const CARD_SIZES = [0.7, 0.85, 1, 1.3, 1.7] as const;
export const DEFAULT_CARD_SIZE = 2;

export type CardSize = 0 | 1 | 2 | 3 | 4;

export function parseCardSize(raw: string | null): CardSize {
	const level = raw === null || !/^[0-4]$/.test(raw) ? DEFAULT_CARD_SIZE : Number(raw);
	return level as CardSize;
}

export const cardScale = (size: CardSize): number => CARD_SIZES[size];

/** One step larger (+1) or smaller (-1), stopping at the ends. */
export function stepCardSize(size: CardSize, by: 1 | -1): CardSize {
	return Math.min(4, Math.max(0, size + by)) as CardSize;
}
