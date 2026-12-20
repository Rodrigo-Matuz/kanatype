import { useMotionValue, useSpring } from "motion/react";
import * as m from "motion/react-m";
import { useEffect } from "react";
import { useAllowed } from "@/components/motion/context";
import { scrollShare } from "@/lib/motion/scroll";

/** The element that scrolls: `.app-shell` in the desktop app (the page scrolls under a fixed header), else the window. */
function scrollArea(): HTMLElement | null {
	const root = globalThis.document?.documentElement;
	if (!root || root.dataset.windowChrome !== "true") return null;
	return globalThis.document.querySelector<HTMLElement>(".app-shell");
}

/**
 * A thin bar along the top edge that fills as the page is scrolled (full motion only). It follows
 * the scroll with a little spring, so it settles instead of jumping.
 */
export function ScrollProgress() {
	const lively = useAllowed("extra");
	const share = useMotionValue(0);
	const smooth = useSpring(share, { stiffness: 300, damping: 40, mass: 0.4 });

	useEffect(() => {
		if (!lively) return;
		const read = () => {
			const area = scrollArea();
			const root = globalThis.document.documentElement;
			share.set(
				area
					? scrollShare(area.scrollTop, area.scrollHeight, area.clientHeight)
					: scrollShare(globalThis.scrollY, root.scrollHeight, globalThis.innerHeight),
			);
		};
		read();
		// A new page has another height, and the scroll area is found again after a route change.
		const target: EventTarget = scrollArea() ?? globalThis;
		target.addEventListener("scroll", read, { passive: true });
		globalThis.addEventListener("resize", read);
		globalThis.addEventListener("hashchange", read);
		return () => {
			target.removeEventListener("scroll", read);
			globalThis.removeEventListener("resize", read);
			globalThis.removeEventListener("hashchange", read);
		};
	}, [lively, share]);

	if (!lively) return null;
	return <m.div aria-hidden="true" className="scroll-progress" style={{ scaleX: smooth }} />;
}
