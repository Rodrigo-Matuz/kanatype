import type { Variants } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { useMotionLevel } from "@/components/motion/context";
import { allows } from "@/lib/motion/level";
import { AT_REST, enterFrom, staggerGap, transitionFor } from "@/lib/motion/presets";

const LISTS = { ul: m.ul, ol: m.ol, div: m.div };
const ITEMS = { li: m.li, div: m.div };

/** The variants of a list that comes in one item after another. */
function listVariants(gap: number): Variants {
	return { hidden: {}, shown: { transition: { staggerChildren: gap, delayChildren: 0.04 } } };
}

/**
 * A list whose `StaggerItem`s come in one after another, at full motion. At the other levels the
 * list and its items are plain elements.
 */
export function Stagger({
	as = "ul",
	className,
	children,
}: {
	as?: "ul" | "div" | "ol";
	className?: string;
	children: ReactNode;
}) {
	const level = useMotionLevel();
	const Tag = LISTS[as] as typeof m.ul;
	if (!allows(level, "extra")) return <Tag className={className}>{children}</Tag>;
	return (
		<Tag
			className={className}
			initial="hidden"
			animate="shown"
			variants={listVariants(staggerGap(level))}
		>
			{children}
		</Tag>
	);
}

/** One item of a `Stagger`. */
export function StaggerItem({
	as = "li",
	className,
	children,
}: {
	as?: "li" | "div";
	className?: string;
	children: ReactNode;
}) {
	const level = useMotionLevel();
	const Tag = ITEMS[as] as typeof m.li;
	if (!allows(level, "extra")) return <Tag className={className}>{children}</Tag>;
	return (
		<Tag
			className={className}
			variants={{
				hidden: enterFrom("up", level),
				shown: { ...AT_REST, transition: transitionFor(level, "up") },
			}}
		>
			{children}
		</Tag>
	);
}
