import type { HTMLMotionProps } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { useAllowed, useMotionLevel } from "@/components/motion/context";
import {
	type Verdict as VerdictKind,
	verdictKeyframes,
	verdictTransition,
} from "@/lib/motion/presets";

/** What `Verdict` takes: the element's own props, and what to show. */
export type VerdictProps = Omit<
	HTMLMotionProps<"div">,
	"animate" | "transition" | "initial" | "children"
> & {
	children?: ReactNode;
	/** What to play, or nothing for a resting element. */
	verdict?: VerdictKind;
	/** How many verdicts have been given so far; a new number plays the shake again. */
	turn?: number;
};

/**
 * A `div` that shakes when the learner answers wrong and pops when they answer right. It is a main
 * animation: it is the answer to what they just did, so it plays at reduced motion too, only
 * smaller. Where the level allows no motion it is a plain `div`.
 */
export function Verdict({ verdict, turn = 0, children, ...rest }: VerdictProps) {
	const level = useMotionLevel();
	const allowed = useAllowed("main");
	if (!allowed) return <div {...(rest as object)}>{children}</div>;
	return (
		<m.div
			{...rest}
			animate={verdict ? verdictKeyframes(verdict, level, turn) : undefined}
			transition={verdictTransition(level)}
		>
			{children}
		</m.div>
	);
}

/**
 * Like `Verdict`, for a `button`: the choices of a multiple-choice question shake or pop on their own.
 */
export function VerdictButton({
	verdict,
	turn = 0,
	children,
	...rest
}: Omit<HTMLMotionProps<"button">, "animate" | "transition" | "initial" | "children"> & {
	children?: ReactNode;
	verdict?: VerdictKind;
	turn?: number;
}) {
	const level = useMotionLevel();
	const allowed = useAllowed("main");
	if (!allowed) return <button {...(rest as object)}>{children}</button>;
	return (
		<m.button
			{...rest}
			animate={verdict ? verdictKeyframes(verdict, level, turn) : undefined}
			transition={verdictTransition(level)}
		>
			{children}
		</m.button>
	);
}
