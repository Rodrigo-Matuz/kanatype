import { lazyPage } from "@/lib/core/lazyPage";

/**
 * Every page except Practice, which is the start page and ships with the app's first chunk. The
 * others load when they are first visited, so nobody parses the Settings, Cards or Reference code
 * just to practise.
 */
export const CardsPage = lazyPage(() => import("@/pages/Cards/Cards"));
/** The page shown for any path no route matches. Loaded on first use. */
export const NotFoundPage = lazyPage(() => import("@/pages/NotFound/NotFound"));
/** The KanaType Plus page, at `/settings/plus`. Loaded on first use. */
export const PlusPage = lazyPage(() => import("@/pages/Plus/Plus"));
/** The privacy and data page, at `/settings/data`. Loaded on first use. */
export const PrivacyDataPage = lazyPage(() => import("@/pages/PrivacyData/PrivacyData"));
/** The Results page, at `/results`. Loaded on first use. */
export const ResultsPage = lazyPage(() => import("@/pages/Results/Results"));
/** The Settings page, at `/settings`. Loaded on first use. */
export const SettingsPage = lazyPage(() => import("@/pages/Settings/Settings"));
/** The kana and kanji reference table, at `/table`. Loaded on first use. */
export const TablePage = lazyPage(() => import("@/pages/Table/Table"));
/** The text typing page, at `/text`. Loaded on first use. */
export const TextPage = lazyPage(() => import("@/pages/Text/Text"));

/** Loads every page now (tests start from this, so a page is there as soon as it is rendered). */
export function preloadPages() {
	return Promise.all(
		[
			CardsPage,
			NotFoundPage,
			PlusPage,
			PrivacyDataPage,
			ResultsPage,
			SettingsPage,
			TablePage,
			TextPage,
		].map((page) => page.preload()),
	);
}
