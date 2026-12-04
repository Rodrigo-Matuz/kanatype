import { isTauri } from "@tauri-apps/api/core";

/** A phone or tablet (Android, iOS), in the app or a mobile browser. */
export function isMobileDevice(): boolean {
	return /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent ?? "");
}

/** The desktop app: native window controls, window dragging and the desktop updater. */
export function isDesktopApp(): boolean {
	return isTauri() && !isMobileDevice();
}

/** The Android app (as opposed to a mobile browser). */
export function isAndroidApp(): boolean {
	return isTauri() && /Android/i.test(globalThis.navigator?.userAgent ?? "");
}
