/**
 * Desktop zoom: five levels, level 2 being the app's normal size. The scale factors are
 * provisional until every page has been checked at every level in the real app.
 */
export const ZOOM_LEVELS = [1, 2, 3, 4, 5] as const;
/**
 * One of the five zoom steps, 1 to 5; 2 is the normal size. Stored by the `zoomLevel` preference.
 */
export type ZoomLevel = (typeof ZOOM_LEVELS)[number];
/** The zoom level used when nothing usable is stored: the normal size. */
export const DEFAULT_ZOOM_LEVEL: ZoomLevel = 2;
/**
 * The scale factor of each level, level 1 first. Development builds can replace them with
 * `kanatype-zoom-factors`.
 */
export const DEFAULT_ZOOM_FACTORS: readonly number[] = [0.9, 1, 1.15, 1.3, 1.5];

/** The smallest page, in CSS pixels, the layouts are designed for (a small phone). */
export const MIN_CSS_WIDTH = 360;
/**
 * The smallest page height, in CSS pixels, the layouts are designed for; `fitLevel` refuses a zoom
 * that would leave less.
 */
export const MIN_CSS_HEIGHT = 480;

/** Rounds to a whole level and limits it to 1 to 5; a value that is not a finite number gives 2. */
export function clampLevel(level: number): ZoomLevel {
	const rounded = Math.round(level);
	return Math.min(5, Math.max(1, Number.isFinite(rounded) ? rounded : 2)) as ZoomLevel;
}

/** A valid set of five increasing factors, or null. */
export function parseFactors(value: unknown): number[] | null {
	if (!Array.isArray(value) || value.length !== 5) return null;
	const numbers = value.map(Number);
	const sane = numbers.every((n) => Number.isFinite(n) && n >= 0.5 && n <= 3);
	const increasing = numbers.every((n, i) => i === 0 || n > numbers[i - 1]);
	return sane && increasing ? numbers : null;
}

/** The scale factor for a level (1 means no scaling); 1 when `factors` has no entry for it. */
export function scaleFor(
	level: ZoomLevel,
	factors: readonly number[] = DEFAULT_ZOOM_FACTORS,
): number {
	return factors[level - 1] ?? 1;
}

/** The level's factor as a rounded percentage, such as `100%`. */
export function percentLabel(
	level: ZoomLevel,
	factors: readonly number[] = DEFAULT_ZOOM_FACTORS,
): string {
	return `${Math.round(scaleFor(level, factors) * 100)}%`;
}

/**
 * The size of the window in CSS pixels at 100% zoom: what is available before any zoom.
 * `innerWidth` is measured at the scale currently applied.
 */
export function baseViewport(innerWidth: number, innerHeight: number, appliedScale: number) {
	return { width: innerWidth * appliedScale, height: innerHeight * appliedScale };
}

/** The highest level, up to `wanted`, whose zoomed page still has the room the layouts need. */
export function fitLevel(
	wanted: ZoomLevel,
	base: { width: number; height: number },
	factors: readonly number[] = DEFAULT_ZOOM_FACTORS,
): ZoomLevel {
	for (let level = wanted; level > 1; level--) {
		const scale = scaleFor(level as ZoomLevel, factors);
		if (base.width / scale >= MIN_CSS_WIDTH && base.height / scale >= MIN_CSS_HEIGHT) {
			return level as ZoomLevel;
		}
	}
	return 1;
}

/** What a Ctrl+key press asks for: a step, or a reset. Null when it is not a zoom key. */
export function zoomKey(
	event: Pick<KeyboardEvent, "key" | "code" | "ctrlKey" | "metaKey" | "altKey">,
): "in" | "out" | "reset" | null {
	if (!(event.ctrlKey || event.metaKey) || event.altKey) return null;
	if (event.key === "+" || event.key === "=" || event.code === "NumpadAdd") return "in";
	if (event.key === "-" || event.key === "_" || event.code === "NumpadSubtract") return "out";
	if (event.key === "0" || event.code === "Numpad0") return "reset";
	return null;
}

/** The level a zoom key leads to (or the same level at the ends of the range). */
export function levelAfterKey(current: ZoomLevel, key: "in" | "out" | "reset"): ZoomLevel {
	if (key === "reset") return DEFAULT_ZOOM_LEVEL;
	return clampLevel(current + (key === "in" ? 1 : -1));
}

/** The scale the page is shown at right now (kept so the window's base size can be derived). */
export const appliedZoom = { scale: 1 };
