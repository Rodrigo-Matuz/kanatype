import { lazyPage } from "@/lib/lazyPage";

/**
 * Every page except Practice, which is the start page and ships with the app's first chunk. The
 * others load when they are first visited, so nobody parses the Settings, Cards or Reference code
 * just to practise.
 */
export const CardsPage = lazyPage(() => import("@/pages/Cards"));
export const NotFoundPage = lazyPage(() => import("@/pages/NotFound"));
export const PlusPage = lazyPage(() => import("@/pages/Plus"));
export const PrivacyDataPage = lazyPage(() => import("@/pages/PrivacyData"));
export const ResultsPage = lazyPage(() => import("@/pages/Results"));
export const SettingsPage = lazyPage(() => import("@/pages/Settings"));
export const TablePage = lazyPage(() => import("@/pages/Table"));
export const TextPage = lazyPage(() => import("@/pages/Text"));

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
