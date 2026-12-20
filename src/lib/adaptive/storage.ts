import { emptyProgress, type Progress, parseProgress } from "./model";

/** Where progress lives. localStorage works in browsers, Tauri desktop and mobile webviews;
 * a native store (Tauri store plugin, SQLite) can implement the same interface later. */
export interface ProgressStore {
	load(): Progress;
	save(progress: Progress): void;
	clear(): void;
}

/** The localStorage key `localProgressStore` uses when it is not given another. */
export const PROGRESS_STORAGE_KEY = "kanatype-progress-v1";

/**
 * A `ProgressStore` on localStorage under `key`. `load` gives empty progress when nothing valid
 * is stored or storage is unavailable; `save` and `clear` ignore storage errors.
 */
export function localProgressStore(key = PROGRESS_STORAGE_KEY): ProgressStore {
	return {
		load() {
			try {
				return parseProgress(JSON.parse(globalThis.localStorage?.getItem(key) ?? "null"));
			} catch {
				return emptyProgress();
			}
		},
		save(progress) {
			try {
				globalThis.localStorage?.setItem(key, JSON.stringify(progress));
			} catch {
				/* Storage full or disabled (private mode): practice continues unsaved. */
			}
		},
		clear() {
			try {
				globalThis.localStorage?.removeItem(key);
			} catch {
				/* Storage disabled. */
			}
		},
	};
}

/**
 * Debounces writes (serializing on every answer is wasteful on phones) and flushes when the
 * page is hidden or closed: mobile OSes may kill a backgrounded webview without warning.
 */
export function createProgressSaver(store: ProgressStore, delay = 800) {
	let pending: Progress | null = null;
	let timer: ReturnType<typeof setTimeout> | null = null;

	function flush() {
		if (timer !== null) clearTimeout(timer);
		timer = null;
		if (pending) store.save(pending);
		pending = null;
	}

	function onHidden() {
		if (globalThis.document?.visibilityState !== "visible") flush();
	}

	globalThis.document?.addEventListener?.("visibilitychange", onHidden);
	globalThis.addEventListener?.("pagehide", flush);

	return {
		schedule(progress: Progress) {
			pending = progress;
			if (timer !== null) clearTimeout(timer);
			timer = setTimeout(flush, delay);
		},
		flush,
		/** Drops a pending write (used by "reset progress"). */
		cancel() {
			if (timer !== null) clearTimeout(timer);
			timer = null;
			pending = null;
		},
		dispose() {
			flush();
			globalThis.document?.removeEventListener?.("visibilitychange", onHidden);
			globalThis.removeEventListener?.("pagehide", flush);
		},
	};
}
