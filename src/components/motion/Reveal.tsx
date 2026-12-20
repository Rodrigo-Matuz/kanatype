import { AnimatePresence, type HTMLMotionProps } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { useMotionLevel } from "@/components/motion/context";
import { allows, type MotionTier } from "@/lib/motion/level";
import {
	type Entrance,
	enterFrom,
	exitTransition,
	restAt,
	transitionFor,
} from "@/lib/motion/presets";

/** The elements `Reveal` can render as. */
export type RevealTag =
	| "div"
	| "section"
	| "article"
	| "aside"
	| "header"
	| "li"
	| "ul"
	| "p"
	| "span"
	| "h1"
	| "h2";

const TAGS = {
	div: m.div,
	section: m.section,
	article: m.article,
	aside: m.aside,
	header: m.header,
	li: m.li,
	ul: m.ul,
	p: m.p,
	span: m.span,
	h1: m.h1,
	h2: m.h2,
} satisfies Record<RevealTag, unknown>;

/** What `Reveal` takes besides the element's own props. */
export type RevealProps = Omit<
	HTMLMotionProps<"div">,
	| "initial"
	| "animate"
	| "exit"
	| "transition"
	| "variants"
	| "whileInView"
	| "viewport"
	| "whileHover"
	| "whileTap"
	| "whileFocus"
	| "drag"
	| "layout"
	| "layoutId"
> & {
	/** Which way it comes in. Default: up. */
	kind?: Entrance;
	/** Seconds to wait before it comes in (full motion only). */
	delay?: number;
	/**
	 * `main` plays at reduced and full motion; `extra` only at full. Use `main` for the thing a
	 * person is looking at or has just asked for, and `extra` for everything around it.
	 */
	tier?: MotionTier;
	/** Wait until it scrolls into view before coming in (full motion only; otherwise it just shows). */
	inView?: boolean;
	/** Which element to render. Default: div. */
	as?: RevealTag;
	/** It replaces something that was there a frame ago, so at reduced motion it starts part way instead of from nothing. */
	swap?: boolean;
	/** Lift a little under the pointer (full motion only). */
	lift?: boolean;
	/** Slide to its new place when the layout around it changes (full motion only). */
	layout?: boolean;
	/** Fade out when it is removed. It has to be inside a `Presence` (full motion only). */
	leaves?: boolean;
	children?: ReactNode;
};

/**
 * An element that comes in when it is first shown: faded, sliding a little, scaled or popping,
 * depending on `kind`, the motion level and the `tier`. Where the level does not allow it, it is a
 * plain element that is simply there.
 */
export function Reveal({
	kind = "up",
	delay = 0,
	tier = "extra",
	inView = false,
	as = "div",
	lift = false,
	layout = false,
	leaves = false,
	swap = false,
	children,
	...rest
}: RevealProps) {
	const level = useMotionLevel();
	const Tag = TAGS[as] as typeof m.div;
	if (!allows(level, tier)) return <Tag {...rest}>{children}</Tag>;
	const from = enterFrom(kind, level, swap);
	const transition = transitionFor(level, kind, level === "full" ? delay : 0);
	const scrolled = inView && level === "full";
	return (
		<Tag
			{...rest}
			initial={from}
			animate={scrolled ? undefined : restAt(level)}
			exit={
				leaves && level === "full"
					? { ...enterFrom("fade", level), transition: exitTransition(level) }
					: undefined
			}
			whileInView={scrolled ? restAt(level) : undefined}
			viewport={scrolled ? { once: true, margin: "0px 0px -8% 0px" } : undefined}
			whileHover={lift && level === "full" ? { y: -3 } : undefined}
			layout={layout && level === "full" ? "position" : undefined}
			transition={transition}
		>
			{children}
		</Tag>
	);
}

/**
 * Shows `children` with an exit animation when they leave. Where the level does not allow motion
 * for this `tier` it renders them as they are, so nothing waits for an animation that will not play.
 */
export function Presence({
	children,
	tier = "main",
	mode = "sync",
}: {
	children: ReactNode;
	tier?: MotionTier;
	/** `popLayout` lets a leaving item stop taking space at once (a message replaced by another). */
	mode?: "sync" | "popLayout" | "wait";
}) {
	const level = useMotionLevel();
	if (!allows(level, tier)) return <>{children}</>;
	return (
		<AnimatePresence initial={false} mode={mode}>
			{children}
		</AnimatePresence>
	);
}

/**
 * Like `Reveal`, for something that is added and removed while the page is open (a message, a
 * banner, a row): it comes in, and goes out again when it leaves. Put it inside `Presence`.
 */
export function Leaving({
	kind = "up",
	tier = "main",
	as = "div",
	children,
	...rest
}: Omit<RevealProps, "delay" | "inView">) {
	const level = useMotionLevel();
	const Tag = TAGS[as] as typeof m.div;
	if (!allows(level, tier)) return <Tag {...rest}>{children}</Tag>;
	return (
		<Tag
			{...rest}
			initial={enterFrom(kind, level)}
			animate={restAt(level)}
			exit={{ ...enterFrom(kind, level), transition: exitTransition(level) }}
			transition={transitionFor(level, kind)}
		>
			{children}
		</Tag>
	);
}
