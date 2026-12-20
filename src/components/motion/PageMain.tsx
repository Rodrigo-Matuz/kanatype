import * as m from "motion/react-m";
import type { ComponentProps } from "react";
import { useMotionLevel } from "@/components/motion/context";
import { allows } from "@/lib/motion/level";
import { AT_REST, enterFrom, transitionFor } from "@/lib/motion/presets";

type MainProps = Omit<
	ComponentProps<"main">,
	"onDrag" | "onDragStart" | "onDragEnd" | "onAnimationStart" | "onAnimationEnd"
>;

/**
 * The `<main>` of a page. When a page opens its content comes in (a short fade at reduced motion,
 * a fade and a small rise at full motion); the header stays as it is. This is the page transition:
 * each page is a route of its own, and the main part is the thing being looked at.
 */
export function PageMain({ children, ...rest }: MainProps) {
	const level = useMotionLevel();
	if (!allows(level, "main")) return <main {...rest}>{children}</main>;
	return (
		<m.main
			{...rest}
			initial={enterFrom(level === "full" ? "up" : "fade", level)}
			animate={AT_REST}
			transition={transitionFor(level, "up")}
		>
			{children}
		</m.main>
	);
}
