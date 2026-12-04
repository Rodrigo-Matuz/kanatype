import { invoke } from "@tauri-apps/api/core";
import type { Update } from "@tauri-apps/plugin-updater";
import type { InstallKind, UpdateAdapter } from "./updater";

/**
 * Desktop adapter over the Tauri updater and process plugins. The plugin checks the signed
 * feed, verifies the Minisign signature of the payload before installing, and on Windows
 * closes the app when the installer starts. Imports are lazy so browser builds never load them.
 */
export function nativeUpdateAdapter(): UpdateAdapter {
	let update: Update | null = null;
	return {
		installKind: () => invoke<InstallKind>("install_kind"),
		async check(target) {
			const { check } = await import("@tauri-apps/plugin-updater");
			await update?.close().catch(() => {});
			update = await check({ target, timeout: 15_000 });
			return update
				? {
						version: update.version,
						currentVersion: update.currentVersion,
						notes: update.body ?? "",
					}
				: null;
		},
		async install(onProgress) {
			if (!update) throw new Error("No update was checked");
			let total = 0;
			let received = 0;
			await update.downloadAndInstall((event) => {
				if (event.event === "Started") {
					total = event.data.contentLength ?? 0;
					onProgress(total ? 0 : null);
				} else if (event.event === "Progress") {
					received += event.data.chunkLength;
					onProgress(total ? received / total : null);
				}
			});
			// Linux (AppImage) replaces the file in place; restart into the new version.
			const { relaunch } = await import("@tauri-apps/plugin-process");
			await relaunch();
		},
	};
}
