/** How large the card text is shown while looking through or revising cards: five steps, normal in the middle. */
export const CARD_SIZES = [0.3, 0.55, 1, 1.3, 1.7] as const;
/** The normal size: an index into `CARD_SIZES` (scale 1). */
export const DEFAULT_CARD_SIZE = 2;

/** A size step, an index into `CARD_SIZES`; stored as a single digit in the preferences. */
export type CardSize = 0 | 1 | 2 | 3 | 4;

/** Reads a stored size, a single digit 0 to 4. null or anything else gives `DEFAULT_CARD_SIZE`. */
export function parseCardSize(raw: string | null): CardSize {
	const level = raw === null || !/^[0-4]$/.test(raw) ? DEFAULT_CARD_SIZE : Number(raw);
	return level as CardSize;
}

/** The factor to multiply the card text size by for this size (1 is normal). */
export const cardScale = (size: CardSize): number => CARD_SIZES[size];

/** One step larger (+1) or smaller (-1), stopping at the ends. */
export function stepCardSize(size: CardSize, by: 1 | -1): CardSize {
	return Math.min(4, Math.max(0, size + by)) as CardSize;
}

/** The same five steps for the practice prompt, a narrower range: the character must stay readable and
the answers must stay in reach. */
export const PRACTICE_SIZES = [0.7, 0.85, 1, 1.25, 1.5] as const;

/** The factor to multiply the practice prompt's size by for this step (1 is normal). */
export const practiceScale = (size: CardSize): number => PRACTICE_SIZES[size];

/** The same five steps for a text being typed: about 16 to 36px of passage. */
export const TEXT_SIZES = [0.75, 0.85, 1, 1.3, 1.65] as const;

/** The factor to multiply the passage and the answer box by for this step (1 is normal). */
export const textScale = (size: CardSize): number => TEXT_SIZES[size];
