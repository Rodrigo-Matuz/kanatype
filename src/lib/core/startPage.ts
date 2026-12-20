/** The pages the app can open on, in the order of the header menu. Every one exists on every platform. */
export const START_PAGES = [
	{ path: "/", label: "app.navigation.practice" },
	{ path: "/text", label: "app.navigation.text" },
	{ path: "/cards", label: "app.navigation.cards" },
	{ path: "/results", label: "app.navigation.results" },
	{ path: "/table", label: "app.navigation.reference" },
	{ path: "/settings", label: "app.navigation.settings" },
] as const;

/** The route path of one of `START_PAGES`. */
export type StartPage = (typeof START_PAGES)[number]["path"];

/** The start page used when nothing valid is stored: the practice page. */
export const DEFAULT_START_PAGE: StartPage = "/";

/** A stored value is used only if it names one of the pages. */
export function parseStartPage(raw: string | null): StartPage {
	return START_PAGES.find((page) => page.path === raw)?.path ?? DEFAULT_START_PAGE;
}

/**
 * Where to go when the app opens. Only a plain start (no page named in the address) moves; a
 * link to a specific page, or a reload on one, stays where it is.
 */
export function startRedirect(pathname: string, chosen: StartPage): StartPage | null {
	return pathname === "/" && chosen !== "/" ? chosen : null;
}
