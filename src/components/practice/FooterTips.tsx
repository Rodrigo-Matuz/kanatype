import { useEffect, useRef, useState } from "react";
import { useTip } from "@/hooks/practice/useTip";
import { useLanguage } from "@/i18n/LanguageProvider";

/** The practice page footer: one short tip, rotating now and then (paused while pointed at). */
export default function FooterTips() {
	const { t, tr } = useLanguage();
	const footer = useRef<HTMLElement>(null);
	const [paused, setPaused] = useState(false);
	const tip = useTip(paused);
	useEffect(() => {
		const element = footer.current;
		if (!element) return;
		const pause = () => setPaused(true);
		const resume = () => setPaused(false);
		element.addEventListener("pointerenter", pause);
		element.addEventListener("pointerleave", resume);
		return () => {
			element.removeEventListener("pointerenter", pause);
			element.removeEventListener("pointerleave", resume);
		};
	}, []);
	return (
		<footer ref={footer} className="app-footer">
			{tip && (
				<p className="footer-tip" data-kind={tip.kind}>
					<span className="footer-tip-label">{t("tips.label")}</span>
					<span>{tr(tip.key)}</span>
				</p>
			)}
		</footer>
	);
}
