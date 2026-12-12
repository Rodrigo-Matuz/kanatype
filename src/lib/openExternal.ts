import { isTauri } from "@tauri-apps/api/core";

/** Opens a URL in the system browser (the app's own webview never navigates away). */
export async function openExternal(url: string) {
	if (isTauri()) {
		const { openUrl } = await import("@tauri-apps/plugin-opener");
		await openUrl(url);
	} else {
		globalThis.open?.(url, "_blank", "noopener,noreferrer");
	}
}

/**
 * Opens the learner's mail app with a prepared message. In a browser it goes through the page's
 * own address (a new tab would stay empty when the browser hands a `mailto:` to the mail app).
 */
export async function openMail(link: string) {
	if (isTauri()) {
		const { openUrl } = await import("@tauri-apps/plugin-opener");
		await openUrl(link);
	} else if (globalThis.location) {
		globalThis.location.href = link;
	}
}
