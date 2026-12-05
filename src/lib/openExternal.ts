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
