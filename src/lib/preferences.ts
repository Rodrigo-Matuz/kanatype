import { useCallback, useSyncExternalStore } from "react";

/**
 * Device-local preferences. Every preference is a typed definition (storage key, default, how to
 * read and write its stored text), so settings share one place for validation and persistence.
 * Stored in localStorage; components re-render when a preference changes anywhere in the app.
 * Invalid or missing stored text always falls back to the default: a bad value never throws.
 */
export type Preference<T> = {
	/** localStorage key. Existing keys keep their names so users keep their settings. */
	readonly key: string;
	readonly defaultValue: T;
	/** Reads the stored text (null when absent). Must return a valid value for any input. */
	readonly parse: (raw: string | null) => T;
	/** Stored text for a value, or null to remove the key (the default is stored as absent). */
	readonly serialize: (value: T) => string | null;
};

type StorageLike = Pick<Storage, "getItem" | "setItem" | "removeItem">;

const listeners = new Map<string, Set<() => void>>();
const notify = (key: string) => {
	for (const listener of listeners.get(key) ?? []) listener();
};
const subscribeTo = (key: string) => (listener: () => void) => {
	const set = listeners.get(key) ?? new Set();
	set.add(listener);
	listeners.set(key, set);
	return () => {
		set.delete(listener);
	};
};

function rawValue(key: string, storage: StorageLike | undefined): string | null {
	try {
		return storage?.getItem(key) ?? null;
	} catch {
		return null;
	}
}

export function readPreference<T>(
	preference: Preference<T>,
	storage: StorageLike | undefined = globalThis.localStorage,
): T {
	try {
		return preference.parse(rawValue(preference.key, storage));
	} catch {
		return preference.defaultValue;
	}
}

export function writePreference<T>(
	preference: Preference<T>,
	value: T,
	storage: StorageLike | undefined = globalThis.localStorage,
) {
	try {
		const text = preference.serialize(value);
		if (text === null) storage?.removeItem(preference.key);
		else storage?.setItem(preference.key, text);
	} catch {
		/* Storage disabled or full: the choice lasts until the app closes. */
	}
	notify(preference.key);
}

type Cache = { raw: string | null; has: boolean; value: unknown };
const caches = new WeakMap<object, Cache>();

/**
 * The preference's current value and a setter; re-renders on change. Values are cached by their
 * stored text, so object values keep one identity until they really change (a requirement of
 * `useSyncExternalStore`).
 */
export function usePreference<T>(preference: Preference<T>): [T, (value: T) => void] {
	let cache = caches.get(preference);
	if (!cache) {
		cache = { raw: null, has: false, value: undefined };
		caches.set(preference, cache);
	}
	const entry = cache;
	const value = useSyncExternalStore(
		subscribeTo(preference.key),
		() => {
			const raw = rawValue(preference.key, globalThis.localStorage);
			if (!entry.has || entry.raw !== raw) {
				entry.raw = raw;
				entry.has = true;
				entry.value = readPreference(preference);
			}
			return entry.value as T;
		},
		() => preference.defaultValue,
	);
	const set = useCallback((next: T) => writePreference(preference, next), [preference]);
	return [value, set];
}

/** Whether the desktop header shows minimize, maximize and close (default: shown). */
export const windowButtons: Preference<boolean> = {
	key: "kanatype-window-buttons",
	defaultValue: true,
	parse: (raw) => raw !== "hidden",
	serialize: (shown) => (shown ? null : "hidden"),
};
