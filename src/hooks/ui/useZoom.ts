import { useCallback } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { usePreference, zoomFactorsDev, zoomLevel } from "@/lib/core/preferences";
import {
	appliedZoom,
	baseViewport,
	DEFAULT_ZOOM_FACTORS,
	fitLevel,
	type ZoomLevel,
} from "@/lib/layout/zoom";

/** The factors in use: the defaults, or in development builds a custom set being tried out. */
export function useZoomFactors(): readonly number[] {
	const [custom] = usePreference(zoomFactorsDev);
	return import.meta.env.DEV && custom ? custom : DEFAULT_ZOOM_FACTORS;
}

/** The window's size at 100% zoom, from the page size measured at the scale now applied. */
export function currentBase() {
	return baseViewport(globalThis.innerWidth, globalThis.innerHeight, appliedZoom.scale);
}

/**
 * The chosen zoom level and a way to change it. A level the window is too small for is refused
 * with a message and the level stays where it was.
 */
export function useZoomRequest(notify: (message: string) => void) {
	const { t } = useLanguage();
	const [level, setLevel] = usePreference(zoomLevel);
	const factors = useZoomFactors();
	const request = useCallback(
		(wanted: ZoomLevel) => {
			if (wanted === level) return;
			if (fitLevel(wanted, currentBase(), factors) < wanted) {
				notify(t("zoom.tooSmall"));
				return;
			}
			setLevel(wanted);
		},
		[level, setLevel, factors, notify, t],
	);
	return { level, request, factors };
}
