import { ArrowUp } from "lucide-react";
import { AnimatePresence } from "motion/react";
import * as m from "motion/react-m";
import { useEffect, useState } from "react";
import { useMotionLevel } from "@/components/motion/context";
import { useLanguage } from "@/i18n/LanguageProvider";
import { initialScrollTop, nextScrollTop } from "@/lib/layout/scrollTop";
import { allows, currentMotionLevel, scrollBehaviorFor } from "@/lib/motion/level";
import { exitTransition } from "@/lib/motion/presets";

/** In the desktop app the page scrolls inside `.app-shell`, under the fixed header; elsewhere it is the window. */
function scrollArea(): HTMLElement | null {
	const root = globalThis.document?.documentElement;
	if (!root || root.dataset.windowChrome !== "true") return null;
	return globalThis.document.querySelector<HTMLElement>(".app-shell");
}

/** Floating "back to top" button, offered when the reader starts scrolling back up. */
export function ScrollToTop() {
	const { t } = useLanguage();
	const level = useMotionLevel();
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

	const lively = allows(level, "extra");
	const button = visible && (
		<m.button
			key="scroll-top"
			initial={lively ? { opacity: 0, y: 12, scale: 0.9 } : false}
			animate={lively ? { opacity: 1, y: 0, scale: 1 } : undefined}
			exit={
				lively
					? { opacity: 0, y: 12, scale: 0.9, transition: exitTransition(level) }
					: undefined
			}
			whileHover={lively ? { y: -3 } : undefined}
			whileTap={lively ? { scale: 0.92 } : undefined}
			transition={{ type: "spring", stiffness: 480, damping: 28 }}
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
		</m.button>
	);
	return lively ? <AnimatePresence>{button}</AnimatePresence> : button || null;
}
