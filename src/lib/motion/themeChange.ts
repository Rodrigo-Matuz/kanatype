import type { MotionLevel } from "./level";

/**
 * How a change of theme is shown:
 * - `reveal`: the new theme spreads from the button that was pressed, like a drop of ink (View
 *   Transitions, where the web view has them);
 * - `fade`: the colours cross-fade (where it has not);
 * - `instant`: the theme just changes.
 */
export type ThemeChangeStyle = "reveal" | "fade" | "instant";

/** The style for a level: only full motion animates a theme change; it is a flourish, not the main thing. */
export function themeChangeStyle(level: MotionLevel, canViewTransition: boolean): ThemeChangeStyle {
	if (level !== "full") return "instant";
	return canViewTransition ? "reveal" : "fade";
}

/** A point on the page, in pixels from its top left corner. */
export type Point = { x: number; y: number };

/** The radius of the circle around `from` that covers a `width` by `height` page: the distance to its farthest corner. */
export function revealRadius(from: Point, width: number, height: number): number {
	return Math.hypot(Math.max(from.x, width - from.x), Math.max(from.y, height - from.y));
}

/** The two `clip-path` values of the reveal: a point at `from`, and a circle that covers the page. */
export function revealPath(from: Point, width: number, height: number): [string, string] {
	const at = `${Math.round(from.x)}px ${Math.round(from.y)}px`;
	return [
		`circle(0px at ${at})`,
		`circle(${Math.ceil(revealRadius(from, width, height))}px at ${at})`,
	];
}

/** How long each style takes, in milliseconds. */
export const THEME_CHANGE_MS = { reveal: 700, fade: 350 } as const;

/** The subset of `document` and `window` this needs, so it can be tried without a browser. */
export type ThemeChangeHost = {
	root: {
		classList: { add(name: string): void; remove(name: string): void };
		animate?: Element["animate"];
	};
	startViewTransition?: (update: () => void) => { ready: Promise<unknown> };
	size: { width: number; height: number };
	later: (run: () => void, ms: number) => unknown;
};

/**
 * Runs `apply` (which changes the theme, synchronously) in the given style. `from` is where the
 * reveal starts, normally the middle of the button that was pressed. The fade is a class on the
 * root (`theme-fading` in App.css) that turns colour transitions on for a moment.
 */
export function changeTheme(
	apply: () => void,
	style: ThemeChangeStyle,
	from: Point,
	host: ThemeChangeHost,
): void {
	if (style === "reveal" && host.startViewTransition) {
		const transition = host.startViewTransition(apply);
		const [start, end] = revealPath(from, host.size.width, host.size.height);
		void transition.ready
			.then(() => {
				host.root.animate?.(
					{ clipPath: [start, end] },
					{
						duration: THEME_CHANGE_MS.reveal,
						easing: "cubic-bezier(0.5, 0, 0.2, 1)",
						pseudoElement: "::view-transition-new(root)",
					},
				);
			})
			.catch(() => {});
		return;
	}
	if (style === "fade") {
		host.root.classList.add("theme-fading");
		apply();
		host.later(() => host.root.classList.remove("theme-fading"), THEME_CHANGE_MS.fade);
		return;
	}
	apply();
}
