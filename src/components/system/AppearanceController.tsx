import { useEffect } from "react";
import { applyAppearance } from "@/lib/appearance/apply";
import { serializeAppearance } from "@/lib/appearance/theme";
import { appearancePreference, usePreference } from "@/lib/core/preferences";

/** Keeps the learner's colours and corners on the page, in whichever mode it is. */
export default function AppearanceController() {
	const [appearance] = usePreference(appearancePreference);
	const raw = serializeAppearance(appearance);
	useEffect(() => {
		const root = document.documentElement;
		const apply = () => applyAppearance(root, raw, window.localStorage);
		apply();
		// The theme switches by changing the page's class.
		const observer = new window.MutationObserver(apply);
		observer.observe(root, { attributes: true, attributeFilter: ["class"] });
		return () => observer.disconnect();
	}, [raw]);
	return null;
}
