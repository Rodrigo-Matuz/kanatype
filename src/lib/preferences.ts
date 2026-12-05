import { useSyncExternalStore } from "react";

/**
 * Small device-local preferences shared by the header and the settings page. Stored in
 * localStorage; components re-render when a preference changes anywhere in the app.
 */
const WINDOW_BUTTONS_KEY = "kanatype-window-buttons";

const listeners = new Set<() => void>();
const notify = () => {
	for (const listener of listeners) listener();
};
const subscribe = (listener: () => void) => {
	listeners.add(listener);
	return () => listeners.delete(listener);
};

/** Whether the desktop header shows minimize, maximize and close (default: shown). */
export function readWindowButtons(storage = globalThis.localStorage): boolean {
	try {
		return storage?.getItem(WINDOW_BUTTONS_KEY) !== "hidden";
	} catch {
		return true;
	}
}

export function setWindowButtons(shown: boolean, storage = globalThis.localStorage) {
	try {
		if (shown) storage?.removeItem(WINDOW_BUTTONS_KEY);
		else storage?.setItem(WINDOW_BUTTONS_KEY, "hidden");
	} catch {
		/* Storage disabled: the choice lasts until the app closes. */
	}
	notify();
}

export function useWindowButtons(): boolean {
	return useSyncExternalStore(
		subscribe,
		() => readWindowButtons(),
		() => true,
	);
}
