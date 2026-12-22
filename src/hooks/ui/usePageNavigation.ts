import { useEffect, useRef } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";

/** The catalog key naming each page in the window title. Practice keeps the app's own title. */
const PAGE_NAMES = {
	"/text": "app.navigation.text",
	"/cards": "app.navigation.cards",
	"/results": "app.navigation.results",
	"/table": "app.navigation.reference",
	"/settings": "app.navigation.settings",
	"/settings/data": "data.title",
	"/settings/plus": "plus.title",
} as const;

/** How many frames a lazily loaded page is waited for. */
const FRAMES = 60;

/**
 * Makes a page change known: the title names the page, and when the change left the focus on
 * nothing (the menu that was used is gone), it moves to the new page's content, so the keyboard
 * and a screen reader carry on from there. A page that takes the focus itself keeps it, and
 * nothing is focused that would open a phone keyboard.
 */
export function usePageNavigation(pathname: string) {
	const { t } = useLanguage();
	useEffect(() => {
		const key = PAGE_NAMES[pathname as keyof typeof PAGE_NAMES];
		document.title = key
			? `${t(key).replace(/\.$/, "")} · ${t("app.brand.name")}`
			: t("app.title");
	}, [pathname, t]);

	const previous = useRef(pathname);
	useEffect(() => {
		if (previous.current === pathname) return;
		previous.current = pathname;
		let frame = 0;
		let waited = 0;
		const view = document.defaultView;
		const look = () => {
			const main = document.querySelector("main");
			// One frame later than the page appears, so its own focus has had its turn.
			if ((!main || waited === 0) && waited < FRAMES) {
				waited += 1;
				frame = view?.requestAnimationFrame(look) ?? 0;
				return;
			}
			const active = document.activeElement;
			if (!main || (active && active !== document.body)) return;
			main.setAttribute("tabindex", "-1");
			main.focus({ preventScroll: true });
		};
		look();
		return () => view?.cancelAnimationFrame(frame);
	}, [pathname]);
}
