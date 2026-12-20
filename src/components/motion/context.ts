import { createContext, useContext } from "react";
import { allows, type MotionLevel, type MotionTier } from "@/lib/motion/level";

/**
 * The motion level for everything below it. `none` where no `MotionProvider` is mounted (tests,
 * tools), so a component rendered on its own never animates and never delays an exit.
 */
export const MotionLevelContext = createContext<MotionLevel>("none");

/** The motion level chosen in Settings. */
export function useMotionLevel(): MotionLevel {
	return useContext(MotionLevelContext);
}

/** Whether an animation of this tier plays at the current level. */
export function useAllowed(tier: MotionTier): boolean {
	return allows(useMotionLevel(), tier);
}
