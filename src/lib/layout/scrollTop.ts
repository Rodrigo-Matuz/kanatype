/**
 * When to offer the "back to top" button: after reading far down, a short scroll up (a flick of
 * INTENT pixels) means the reader is heading back, so the button appears; scrolling down again
 * or getting near the top hides it.
 */
export type ScrollTopState = {
	visible: boolean;
	lastY: number;
	/** Where the current scroll direction started. */
	turnY: number;
	down: boolean;
};

/** Pixels of continuous upward (or downward) scrolling that count as intent. */
export const INTENT = 48;

/**
 * The state at scroll position `y` (pixels from the top, 0 by default): button hidden, last
 * direction down.
 */
export const initialScrollTop = (y = 0): ScrollTopState => ({
	visible: false,
	lastY: y,
	turnY: y,
	down: true,
});

/**
 * The state after the page scrolled to `y`. Within half a viewport of the top it resets; more than
 * a viewport down, INTENT pixels of upward scrolling show the button and INTENT pixels of downward
 * scrolling hide it.
 */
export function nextScrollTop(
	state: ScrollTopState,
	y: number,
	viewportHeight: number,
): ScrollTopState {
	if (y <= viewportHeight / 2) return initialScrollTop(y);
	const down = y > state.lastY ? true : y < state.lastY ? false : state.down;
	const turnY = down === state.down ? state.turnY : state.lastY;
	const moved = Math.abs(y - turnY);
	let visible = state.visible;
	// Only worth offering when the top is at least a screen away.
	if (!down && moved >= INTENT && y > viewportHeight) visible = true;
	if (down && moved >= INTENT) visible = false;
	return { visible, lastY: y, turnY, down };
}
