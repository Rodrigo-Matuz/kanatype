import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { useMotionLevel } from "@/components/motion/context";
import { allows } from "@/lib/motion/level";
import { exitTransition } from "@/lib/motion/presets";

/**
 * The navigation menu that drops down from the header. Its visibility is the stylesheet's business
 * (`.header-actions.is-open`); this plays the opening: the menu fades in and slides down a little
 * from the button (only a short fade at reduced motion). Closed, it rests at its normal position, so
 * a layout where the menu is always in view is not touched.
 */
export function Dropdown({
	open,
	id,
	className,
	label,
	children,
}: {
	open: boolean;
	id: string;
	className: string;
	label: string;
	children: ReactNode;
}) {
	const level = useMotionLevel();
	if (!allows(level, "main")) {
		return (
			<nav id={id} className={className} aria-label={label}>
				{children}
			</nav>
		);
	}
	const full = level === "full";
	return (
		<m.nav
			id={id}
			className={className}
			aria-label={label}
			initial={false}
			animate={
				open
					? full
						? { opacity: [0, 1], y: [-10, 0], scale: [0.97, 1] }
						: { opacity: [0, 1] }
					: full
						? { opacity: 1, y: 0, scale: 1 }
						: { opacity: 1 }
			}
			transition={full ? { duration: 0.22, ease: [0.22, 1, 0.36, 1] } : exitTransition(level)}
			style={{ transformOrigin: "top right" }}
		>
			{children}
		</m.nav>
	);
}
