import { ArrowUp } from "lucide-react";
import { useEffect, useState } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { initialScrollTop, nextScrollTop } from "@/lib/scrollTop";

/** Floating "back to top" button, offered when the reader starts scrolling back up. */
export function ScrollToTop() {
	const { t } = useLanguage();
	const [visible, setVisible] = useState(false);

	useEffect(() => {
		// Scroll events arrive at most once per frame; React skips renders when nothing changed.
		let state = initialScrollTop(globalThis.scrollY);
		const onScroll = () => {
			state = nextScrollTop(state, globalThis.scrollY, globalThis.innerHeight);
			setVisible(state.visible);
		};
		globalThis.addEventListener("scroll", onScroll, { passive: true });
		return () => globalThis.removeEventListener("scroll", onScroll);
	}, []);

	if (!visible) return null;
	return (
		<button
			type="button"
			className="scroll-top"
			aria-label={t("app.scrollTop")}
			title={t("app.scrollTop")}
			onClick={() => {
				const reduce = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
				globalThis.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
			}}
		>
			<ArrowUp aria-hidden="true" size={20} />
		</button>
	);
}
