/**
 * On a phone, the on-screen keyboard covers the lower part of the screen. The page that is still
 * visible is the "visual viewport"; when it is clearly shorter than the screen, a keyboard is up.
 * (The share is between a keyboard's usual 35 to 50% and the system bars' 10%.)
 */
export const KEYBOARD_SHARE = 0.75;

/** The part of the window that is visible, in CSS pixels from the top of the page's window. */
export type VisibleArea = { top: number; height: number };

/**
 * Whether the on-screen keyboard is up: the visible height is under KEYBOARD_SHARE of the screen
 * height. False when either height is 0 or unknown.
 */
export function keyboardOpen(visibleHeight: number, screenHeight: number): boolean {
	return screenHeight > 0 && visibleHeight > 0 && visibleHeight < screenHeight * KEYBOARD_SHARE;
}
