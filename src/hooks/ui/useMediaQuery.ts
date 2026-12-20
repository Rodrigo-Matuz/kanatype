import { useSyncExternalStore } from "react";

/** Whether a CSS media query matches now, following changes (resize, zoom, rotation). */
export function useMediaQuery(query: string): boolean {
	return useSyncExternalStore(
		(notify) => {
			const list = globalThis.matchMedia?.(query);
			list?.addEventListener?.("change", notify);
			return () => list?.removeEventListener?.("change", notify);
		},
		() => globalThis.matchMedia?.(query).matches ?? false,
		() => false,
	);
}
