/** A scroll smaller than this is jitter: it is waited on, not acted on. */
export const REVEAL_STEP = 6;

/**
 * Whether the header is out of the way after a scroll from `from` to `to`: it leaves while the
 * reader goes down past it and comes back at the first move up. Null while the move is too small to
 * tell; the caller then keeps `from` where it was, so slow scrolling still adds up.
 */
export function headerHidden(from: number, to: number, height: number): boolean | null {
	if (to <= height) return false;
	if (Math.abs(to - from) < REVEAL_STEP) return null;
	return to > from;
}
