import { LazyMotion, MotionConfig } from "motion/react";
import { type ReactNode, useEffect } from "react";
import { MotionLevelContext } from "@/components/motion/context";
import { motionLevel, usePreference } from "@/lib/core/preferences";
import { applyMotionLevel } from "@/lib/motion/level";

/** Fetches the Motion features once the first screen is up. */
const loadFeatures = () => import("./features").then((module) => module.default);

/**
 * Applies the motion level chosen in Settings to the whole app: it writes `data-motion` on the page
 * (the stylesheet reads it), tells the components below through context, and loads Motion's features
 * lazily. Components never animate unless a level other than `none` is provided here.
 */
export function MotionProvider({ children }: { children: ReactNode }) {
	const [level] = usePreference(motionLevel);
	useEffect(() => {
		applyMotionLevel(level);
	}, [level]);
	return (
		<MotionLevelContext.Provider value={level}>
			<LazyMotion features={loadFeatures} strict>
				{/* Reduced motion is decided by the learner's level, not by Motion's own switch. */}
				<MotionConfig reducedMotion="never">{children}</MotionConfig>
			</LazyMotion>
		</MotionLevelContext.Provider>
	);
}
