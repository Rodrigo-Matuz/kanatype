import * as m from "motion/react-m";
import { type RefObject, useLayoutEffect, useState } from "react";
import { useAllowed, useMotionLevel } from "@/components/motion/context";

type Box = { x: number; y: number; height: number };

/**
 * The bar that marks the next character to type, sliding from character to character as the
 * learner types (a spring at full motion, a quick slide at reduced). It sits inside `box`, the
 * passage, over the character that has the `is-current` class; with no motion the class alone
 * draws the bar, in place, and this renders nothing.
 */
export default function TypeCaret({
	box,
	typed,
	size,
}: {
	box: RefObject<HTMLElement | null>;
	typed: number;
	/** The text size step: the characters move when it changes, without the box changing. */
	size: number;
}) {
	const level = useMotionLevel();
	const allowed = useAllowed("main");
	const [at, setAt] = useState<Box | null>(null);

	// biome-ignore lint/correctness/useExhaustiveDependencies: measures again as the learner types
	useLayoutEffect(() => {
		const element = box.current;
		if (!element || !allowed) return;
		const measure = () => {
			const cell = element.querySelector<HTMLElement>(".is-current");
			setAt(
				cell ? { x: cell.offsetLeft, y: cell.offsetTop, height: cell.offsetHeight } : null,
			);
		};
		measure();
		// The passage reflows when the window or the font changes size.
		const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
		observer?.observe(element);
		return () => observer?.disconnect();
	}, [box, allowed, typed, size]);

	if (!allowed || !at) return null;
	return (
		<m.span
			aria-hidden="true"
			className="text-caret"
			initial={false}
			animate={{ x: at.x, y: at.y, height: at.height }}
			transition={
				level === "full"
					? { type: "spring", stiffness: 700, damping: 40, mass: 0.6 }
					: { duration: 0.07, ease: "easeOut" }
			}
		/>
	);
}
