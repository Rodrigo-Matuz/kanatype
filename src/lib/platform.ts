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

/**
 * Android 13+ shows its own "Copied" confirmation whenever an app writes to the clipboard, so a
 * second one from the app would be redundant.
 */
export function systemConfirmsCopy(userAgent = globalThis.navigator?.userAgent ?? ""): boolean {
	const match = /Android (\d+)/i.exec(userAgent);
	return match !== null && Number(match[1]) >= 13;
}

/** The primary input is touch, where focusing a field opens the on-screen keyboard. */
export function touchFirst(): boolean {
	return globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
}
