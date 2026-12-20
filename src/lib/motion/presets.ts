import type { Transition } from "motion/react";
import type { MotionLevel } from "./level";

/** How a thing comes in: faded only, from a side, scaled up, or a small overshooting pop. */
export type Entrance = "fade" | "up" | "down" | "left" | "right" | "scale" | "pop";

/** The state an animated element starts from. */
export type EnterState = { opacity: number; x?: number; y?: number; scale?: number };

/** The resting state every entrance ends in. */
export const AT_REST = { opacity: 1, x: 0, y: 0, scale: 1 } as const;

/**
 * The state to animate to at this level. Reduced motion only fades, so it names opacity alone and
 * the element never gets a transform; the others name every property an entrance can have touched.
 */
export function restAt(level: MotionLevel): EnterState {
	return level === "reduced" ? { opacity: 1 } : { ...AT_REST };
}

/** Pixels an element travels while coming in (full motion only; reduced motion only fades). */
export function travel(level: MotionLevel): number {
	return level === "full" ? 18 : 0;
}

/**
 * The opacity a thing that replaces another one (a page's content, the next character) starts from at
 * reduced motion. The old one is gone in the same frame, so starting from nothing would blink the
 * area empty and then fade it back in; starting part way settles it in instead.
 */
export const SWAP_FROM = 0.35;

/**
 * The state `kind` starts from at this level. `none` starts at rest: nothing moves. Reduced motion
 * only fades, whatever the `kind` (no travel and no scale: movement is what it is asked to avoid, and
 * a fade is one property, so it cannot be seen half done). `swap` marks a thing that replaces another.
 */
export function enterFrom(kind: Entrance, level: MotionLevel, swap = false): EnterState {
	if (level === "none") return { ...AT_REST };
	if (level === "reduced") return { opacity: swap ? SWAP_FROM : 0 };
	const d = travel(level);
	switch (kind) {
		case "fade":
			return { opacity: 0 };
		case "up":
			return { opacity: 0, y: d };
		case "down":
			return { opacity: 0, y: -d };
		case "left":
			return { opacity: 0, x: d };
		case "right":
			return { opacity: 0, x: -d };
		case "scale":
			return { opacity: 0, scale: 0.94 };
		case "pop":
			return { opacity: 0, scale: 0.88, y: 8 };
	}
}

/** The state a window or panel leaves to: a fade at reduced motion, a fade and a small shrink at full. */
export function leaveTo(level: MotionLevel): EnterState {
	return level === "full" ? { opacity: 0, scale: 0.94, y: 6 } : { opacity: 0 };
}

/** How long and how an entrance plays: quicker and without overshoot when motion is reduced. */
export function transitionFor(level: MotionLevel, kind: Entrance = "up", delay = 0): Transition {
	if (level === "none") return { duration: 0 };
	if (level === "reduced") return { duration: 0.16, ease: "easeOut" };
	if (kind === "pop") return { type: "spring", stiffness: 520, damping: 30, mass: 0.8, delay };
	return { duration: 0.34, ease: [0.22, 1, 0.36, 1], delay };
}

/** How a thing leaves: a short fade, a little shorter than it came in. */
export function exitTransition(level: MotionLevel): Transition {
	return level === "full"
		? { duration: 0.16, ease: "easeIn" }
		: { duration: 0.12, ease: "easeIn" };
}

/** The gap in seconds between the items of a list that comes in one after another. */
export function staggerGap(level: MotionLevel): number {
	return level === "full" ? 0.045 : 0;
}

/** How a thing answers the learner: a shake for a wrong answer, a small pop for a right one. */
export type Verdict = "wrong" | "right";

/**
 * Keyframes for the verdict, or nothing where the level allows no motion. A wrong answer shakes the
 * element sideways (a third as far at reduced motion). `turn` is how many times the element has
 * been shaken: Motion only plays an animation again when its values change, so every other shake
 * goes the other way round.
 */
export function verdictKeyframes(
	verdict: Verdict,
	level: MotionLevel,
	turn = 0,
): { x: number[] } | { scale: number[] } | undefined {
	if (level === "none") return undefined;
	const reach = level === "full" ? 8 : 3;
	if (verdict === "right") return { scale: [1, level === "full" ? 1.06 : 1.02, 1] };
	const sign = turn % 2 === 0 ? 1 : -1;
	return { x: [0, -reach * sign, reach * sign, -reach * 0.6 * sign, reach * 0.6 * sign, 0] };
}

/** How long a verdict animation takes. */
export function verdictTransition(level: MotionLevel): Transition {
	return { duration: level === "full" ? 0.36 : 0.22, ease: "easeOut" };
}
