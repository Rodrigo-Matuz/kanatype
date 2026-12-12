/** How many cards the jump keys and buttons move over. */
export const JUMP = 10;

/**
 * Where to go from card `at` (0-based) among `total` cards, moving `by` cards. One step at a time
 * wraps round the ends (the last card is followed by the first); a longer jump stops at the end
 * instead, because jumping past it would land somewhere nobody asked for.
 */
export function moveBy(at: number, total: number, by: number): number {
	if (total <= 0) return 0;
	if (Math.abs(by) === 1) return (at + by + total) % total;
	return Math.min(total - 1, Math.max(0, at + by));
}

/** The card number typed into the "Go to card" box (1-based) as a 0-based position, or null if it is not a card. */
export function parseCardNumber(text: string, total: number): number | null {
	const trimmed = text.trim();
	if (!/^\d{1,7}$/.test(trimmed)) return null;
	const number = Number(trimmed);
	return number >= 1 && number <= total ? number - 1 : null;
}
