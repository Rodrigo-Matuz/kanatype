/**
 * How much the app moves, chosen by the learner in Settings:
 * - `none`: nothing animates; every change is instant.
 * - `reduced`: only the main things animate (windows and messages that appear, the character and
 *   typing feedback, the main part of a page), briefly and over short distances.
 * - `full`: everything animates, including hover, press, scroll and page changes.
 */
export type MotionLevel = "none" | "reduced" | "full";

/** The levels in the order Settings lists them. */
export const MOTION_LEVELS: readonly MotionLevel[] = ["none", "reduced", "full"];

/**
 * How important an animation is. `main` ones keep working in `reduced` (the thing a person is
 * looking at or has just asked for); `extra` ones are decoration and run only in `full`.
 */
export type MotionTier = "main" | "extra";

/** Whether an animation of this tier plays at this level. */
export function allows(level: MotionLevel, tier: MotionTier): boolean {
	if (level === "none") return false;
	return level === "full" || tier === "main";
}

/**
 * The level for a stored value. Anything that is not a level (nothing stored yet, or a damaged
 * value) follows the system: `reduced` when the person asked their system for less motion, `full`
 * otherwise.
 */
export function parseMotionLevel(raw: unknown, systemWantsLess: boolean): MotionLevel {
	if (raw === "none" || raw === "reduced" || raw === "full") return raw;
	return systemWantsLess ? "reduced" : "full";
}

/** Whether the system is set to reduce motion. False where it cannot be asked. */
export function systemWantsLessMotion(): boolean {
	try {
		return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches === true;
	} catch {
		return false;
	}
}

/** The scroll behaviour for a level: only `full` scrolls smoothly. */
export function scrollBehaviorFor(level: MotionLevel): ScrollBehavior {
	return level === "full" ? "smooth" : "auto";
}

let current: MotionLevel = "none";

/**
 * The level in force, for code outside React (scrolling helpers). `none` until the app starts, so
 * tests and tools that never set a level do not animate.
 */
export function currentMotionLevel(): MotionLevel {
	return current;
}

/**
 * Makes `level` the one in force: remembers it for `currentMotionLevel` and writes it to the
 * page's `data-motion` attribute, which the stylesheet reads to switch CSS transitions and
 * animations off (`none`) or down (`reduced`).
 */
export function applyMotionLevel(
	level: MotionLevel,
	root: HTMLElement | undefined = globalThis.document?.documentElement,
) {
	current = level;
	if (root) root.dataset.motion = level;
}
