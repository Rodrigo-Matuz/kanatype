import { type RefObject, useEffect } from "react";
import { useKeyboardArea } from "@/hooks/ui/useKeyboardArea";
import { currentMotionLevel, scrollBehaviorFor } from "@/lib/motion/level";
import { touchFirst } from "@/lib/platform/platform";

/** How long the web view's own scroll to the focused field is left to happen first. */
const SETTLE_MS = 120;

/**
 * On a touch screen, scrolls the page up until the whole of `target` is above the on-screen
 * keyboard: the web view only brings the focused field into view, which leaves the buttons under
 * it half hidden. `changes` names what can move the target while the keyboard stays up.
 */
export function useKeepAboveKeyboard(target: RefObject<HTMLElement | null>, changes: string) {
	const keyboard = useKeyboardArea(touchFirst());
	const bottom = keyboard ? keyboard.top + keyboard.height : null;
	// biome-ignore lint/correctness/useExhaustiveDependencies: `changes` is the trigger
	useEffect(() => {
		if (bottom === null) return;
		const timer = setTimeout(() => {
			const element = target.current;
			if (!element || element.getBoundingClientRect().bottom <= bottom) return;
			element.scrollIntoView({
				block: "end",
				behavior: scrollBehaviorFor(currentMotionLevel()),
			});
		}, SETTLE_MS);
		return () => clearTimeout(timer);
	}, [bottom, changes, target]);
}
