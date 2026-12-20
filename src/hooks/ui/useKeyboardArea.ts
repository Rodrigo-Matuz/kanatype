import { useEffect, useState } from "react";
import { keyboardOpen, type VisibleArea } from "@/lib/platform/keyboardViewport";

/**
 * The part of the window left above the on-screen keyboard while one is up, or null (no keyboard,
 * a computer, or `enabled` false). It follows the browser's visual viewport, so it is right
 * whether the keyboard shrinks the page or only covers it.
 */
export function useKeyboardArea(enabled: boolean): VisibleArea | null {
	const [area, setArea] = useState<VisibleArea | null>(null);
	useEffect(() => {
		const viewport = globalThis.visualViewport;
		if (!enabled || !viewport) {
			setArea(null);
			return;
		}
		const read = () => {
			const open = keyboardOpen(viewport.height, globalThis.screen?.height ?? 0);
			setArea((previous) => {
				if (!open) return null;
				const next = { top: viewport.offsetTop, height: viewport.height };
				return previous && previous.top === next.top && previous.height === next.height
					? previous
					: next;
			});
		};
		read();
		viewport.addEventListener("resize", read);
		viewport.addEventListener("scroll", read);
		return () => {
			viewport.removeEventListener("resize", read);
			viewport.removeEventListener("scroll", read);
		};
	}, [enabled]);
	return area;
}
