import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { useAllowed } from "@/components/motion/context";
import {
	ANSWER_FROM,
	ANSWER_IN,
	ANSWER_OUT,
	AT_REST,
	CARD_IN,
	CARD_OUT,
	cardEnter,
	cardLeave,
} from "@/lib/motion/presets";

/** How the card moves: which way, and whether it follows another change closely. */
type Way = { direction: number; quick: boolean };

/**
 * The face of a card in the presenter. When `cardKey` changes (the next card, the previous one, a jump
 * by the slider or the number box), the new face slides in from the side it lies on while the old one
 * slips out the other way, so you can see which way you moved. Full motion only; elsewhere it is a plain
 * element and the card is simply replaced. `direction` is 1 for a later card, -1 for an earlier one.
 */
export function CardSwap({
	cardKey,
	direction,
	quick = false,
	className,
	children,
}: {
	cardKey: string;
	direction: number;
	/** The card changed right after the last change (scrubbing): no ghosts, no blinking. */
	quick?: boolean;
	className?: string;
	children: ReactNode;
}) {
	const lively = useAllowed("extra");
	if (!lively) return <span className={className}>{children}</span>;
	const how: Way = { direction, quick };
	return (
		<AnimatePresence initial={false} mode="popLayout" custom={how}>
			<m.span
				key={cardKey}
				className={className}
				custom={how}
				variants={{
					enter: (w: Way) => cardEnter(w.direction, w.quick),
					rest: { ...AT_REST, transition: CARD_IN },
					leave: (w: Way) => ({
						...cardLeave(w.direction, w.quick),
						transition: w.quick ? { duration: 0 } : CARD_OUT,
					}),
				}}
				initial="enter"
				animate="rest"
				exit="leave"
			>
				{children}
			</m.span>
		</AnimatePresence>
	);
}

/**
 * The answer line under a card. Showing or hiding it swaps the text and the hint with a short fade and a
 * small rise instead of a jump (full motion only). The first draw, and a new card, do not animate here:
 * the card's own slide covers that.
 */
export function AnswerSwap({ shown, children }: { shown: boolean; children: ReactNode }) {
	const lively = useAllowed("extra");
	if (!lively) return <>{children}</>;
	return (
		<AnimatePresence initial={false} mode="wait">
			<m.span
				key={shown ? "shown" : "hidden"}
				initial={ANSWER_FROM}
				animate={{ ...AT_REST, transition: ANSWER_IN }}
				exit={{ opacity: 0, transition: ANSWER_OUT }}
			>
				{children}
			</m.span>
		</AnimatePresence>
	);
}
