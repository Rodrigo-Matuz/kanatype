import { useEffect, useRef, useState } from "react";
import { useKeyboardHints } from "@/hooks/ui/useKeyboardHints";
import { capabilities } from "@/lib/platform/platform";
import { newTipHistory, pickTip, type Tip, type TipHistory, tips } from "@/lib/practice/tips";

/** What was shown this session, shared so a tip is not repeated when the page remounts. */
const sessionHistory: TipHistory = newTipHistory();

/** A new tip after this long, unless the pointer or focus is on the tip area. */
export const TIP_ROTATION_MS = 60_000;

/**
 * The tip to show: a new one each time the practice page opens and then one a minute, paused
 * while `paused` is true. The tip text is not announced to screen readers when it changes.
 */
export function useTip(paused: boolean, rotationMs = TIP_ROTATION_MS): Tip | null {
	// Shortcut tips follow the keyboard-hint setting; `touch` means "no keyboard hints".
	const hints = useKeyboardHints();
	const context = useRef({ capabilities: capabilities(), touch: !hints });
	context.current.touch = !hints;
	const [tip, setTip] = useState<Tip | null>(() =>
		pickTip(tips, context.current, sessionHistory),
	);
	useEffect(() => {
		if (paused) return;
		const timer = setInterval(
			() => setTip(pickTip(tips, context.current, sessionHistory)),
			rotationMs,
		);
		return () => clearInterval(timer);
	}, [paused, rotationMs]);
	return tip;
}
