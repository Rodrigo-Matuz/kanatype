import { useTheme } from "next-themes";
import { useCallback } from "react";
import { flushSync } from "react-dom";
import { useMotionLevel } from "@/components/motion/context";
import { changeTheme, type Point, themeChangeStyle } from "@/lib/motion/themeChange";

/** Where a change of theme starts from: the middle of the focused button, else the middle of the window. */
function originOf(): Point {
	const active = globalThis.document?.activeElement;
	if (active && active !== globalThis.document.body) {
		const box = active.getBoundingClientRect();
		if (box.width > 0 || box.height > 0)
			return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
	}
	return { x: globalThis.innerWidth / 2, y: globalThis.innerHeight / 2 };
}

/**
 * Returns a function that sets the theme (`"light"`, `"dark"` or `"system"`), animated according to
 * the motion level: at full motion the new theme spreads out from the button that was pressed, or
 * cross-fades where the web view cannot do that; at the other levels it changes at once.
 */
export function useThemeChange(): (theme: string) => void {
	const { setTheme } = useTheme();
	const level = useMotionLevel();
	return useCallback(
		(theme: string) => {
			const doc = globalThis.document;
			const canView = typeof doc?.startViewTransition === "function";
			changeTheme(
				// The theme class is applied when React has rendered, so render before the browser
				// takes its "after" picture.
				() => flushSync(() => setTheme(theme)),
				themeChangeStyle(level, canView),
				originOf(),
				{
					root: doc.documentElement,
					startViewTransition: canView
						? (update) => doc.startViewTransition(update)
						: undefined,
					size: { width: globalThis.innerWidth, height: globalThis.innerHeight },
					later: (run, ms) => setTimeout(run, ms),
				},
			);
		},
		[setTheme, level],
	);
}
