import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { initialScrollTop, nextScrollTop } from "@/lib/layout/scrollTop";
import { currentMotionLevel, scrollBehaviorFor } from "@/lib/motion/level";

/** In the desktop app the page scrolls inside `.app-shell`, under the fixed header; elsewhere it is the window. */
function scrollArea(): HTMLElement | null {
	const root = globalThis.document?.documentElement;
	if (!root || root.dataset.windowChrome !== "true") return null;
	return globalThis.document.querySelector<HTMLElement>(".app-shell");
}

/** Floating "back to top" button, offered when the reader starts scrolling back up. */
export function ScrollToTop() {
	const { t } = useLanguage();
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		// Scroll events arrive at most once per frame; React skips renders when nothing changed.
		const area = scrollArea();
		const y = () => area?.scrollTop ?? globalThis.scrollY;
		const height = () => area?.clientHeight ?? globalThis.innerHeight;
		let state = initialScrollTop(y());
		const onScroll = () => {
			state = nextScrollTop(state, y(), height());
			setVisible(state.visible);
		};
		const target: EventTarget = area ?? globalThis;
		target.addEventListener("scroll", onScroll, { passive: true });
		return () => target.removeEventListener("scroll", onScroll);
	}, []);

	if (!visible) return null;
	return (
		<button
			type="button"
			className="scroll-top"
			aria-label={t("app.scrollTop")}
			title={t("app.scrollTop")}
			onClick={() => {
				const options: ScrollToOptions = {
					top: 0,
					behavior: scrollBehaviorFor(currentMotionLevel()),
				};
				(scrollArea() ?? globalThis).scrollTo(options);
			}}
		>
			<ArrowUp aria-hidden="true" size={20} />
		</button>
	);
}
