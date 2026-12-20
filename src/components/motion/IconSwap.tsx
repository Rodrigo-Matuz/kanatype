import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import type { ReactNode } from "react";
import { useAllowed } from "@/components/motion/context";

/**
 * Shows one icon and, when `which` changes, turns it out and the next one in (sun and moon, menu
 * and close). At full motion only; otherwise the icon is simply replaced.
 */
export function IconSwap({ which, children }: { which: string; children: ReactNode }) {
	const lively = useAllowed("extra");
	if (!lively) return <>{children}</>;
	return (
		<AnimatePresence mode="wait" initial={false}>
			<m.span
				key={which}
				style={{ display: "inline-flex" }}
				initial={{ opacity: 0, rotate: -80, scale: 0.6 }}
				animate={{ opacity: 1, rotate: 0, scale: 1 }}
				exit={{ opacity: 0, rotate: 80, scale: 0.6 }}
				transition={{ duration: 0.16, ease: "easeOut" }}
			>
				{children}
			</m.span>
		</AnimatePresence>
	);
}
