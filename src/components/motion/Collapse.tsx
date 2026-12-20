import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { useAllowed } from "@/components/motion/context";

/**
 * A panel that opens and closes by growing from and shrinking to nothing in height, for the long
 * explanation behind an (i). Closed, it is hidden and cannot take the focus. Where the motion level
 * allows no motion for it, it is the plain `hidden` element it always was.
 */
export function Collapse({
	id,
	open,
	className,
	children,
}: {
	id: string;
	open: boolean;
	className?: string;
	children: ReactNode;
}) {
	const lively = useAllowed("extra");
	if (!lively) {
		return (
			<div id={id} className={className} hidden={!open}>
				{children}
			</div>
		);
	}
	return (
		<m.div
			id={id}
			initial={false}
			animate={
				open
					? { height: "auto", opacity: 1, visibility: "visible" }
					: { height: 0, opacity: 0, transitionEnd: { visibility: "hidden" } }
			}
			transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
			style={{ overflow: "hidden" }}
		>
			<div className={className}>{children}</div>
		</m.div>
	);
}
