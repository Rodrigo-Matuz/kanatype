import { type AppearanceVars, appearanceVars, parseAppearance } from "./theme";

/**
 * The worked-out variables of the last choice, kept so `public/theme-boot.js` can set them before
 * the first paint without doing the colour maths.
 */
export const APPEARANCE_CACHE_KEY = "kanatype-appearance-vars";

/** Every variable a choice can set, so a removed choice is removed from the page too. */
export const APPEARANCE_VARS = [
	"--background",
	"--card",
	"--popover",
	"--sidebar",
	"--muted",
	"--input",
	"--muted-foreground",
	"--danger-text",
	"--accent-text",
	"--accent-fill",
	"--accent-on-fill",
	"--corner",
	"--radius",
];

/** Sets the variables of the mode the page is in (the `dark` class) on the page. */
export function setAppearanceVars(root: HTMLElement, vars: AppearanceVars): void {
	const mode = vars[root.classList.contains("dark") ? "dark" : "light"];
	for (const name of APPEARANCE_VARS) {
		if (mode[name]) root.style.setProperty(name, mode[name]);
		else root.style.removeProperty(name);
	}
}

/** Applies the stored picks and refreshes the cache for the next start. */
export function applyAppearance(root: HTMLElement, raw: string | null, storage?: Storage): void {
	const vars = appearanceVars(parseAppearance(raw));
	setAppearanceVars(root, vars);
	try {
		if (Object.keys(vars.light).length + Object.keys(vars.dark).length === 0) {
			storage?.removeItem(APPEARANCE_CACHE_KEY);
		} else storage?.setItem(APPEARANCE_CACHE_KEY, JSON.stringify(vars));
	} catch {
		// Without storage the colours still apply for this session.
	}
}
