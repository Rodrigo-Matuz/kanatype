import type { Transition } from "motion/react";
import type { MotionLevel } from "./level";

/** How a thing comes in: faded only, from a side, scaled up, or a small overshooting pop. */
export type Entrance = "fade" | "up" | "down" | "left" | "right" | "scale" | "pop";

/** The state an animated element starts from. A `reduced` level travels a third as far. */
export type EnterState = { opacity: number; x?: number; y?: number; scale?: number };

/** The resting state every entrance ends in. */
export const AT_REST = { opacity: 1, x: 0, y: 0, scale: 1 } as const;

/** Pixels an element travels while coming in. */
export function travel(level: MotionLevel): number {
	return level === "full" ? 18 : 6;
}

/** The state `kind` starts from at this level. `none` starts at rest: nothing moves. */
export function enterFrom(kind: Entrance, level: MotionLevel): EnterState {
	if (level === "none") return { ...AT_REST };
	const d = travel(level);
	const full = level === "full";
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
			return { opacity: 0, scale: full ? 0.94 : 0.98 };
		case "pop":
			return { opacity: 0, scale: full ? 0.88 : 0.97, y: full ? 8 : 3 };
	}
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
