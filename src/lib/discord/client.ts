import { invoke, isTauri } from "@tauri-apps/api/core";
import type { DiscordPayload } from "./payload";

/** Turns Discord status on or off in the desktop app. Never throws: Discord is optional. */
export async function setDiscordEnabled(enabled: boolean): Promise<void> {
	if (!isTauri()) return;
	try {
		await invoke("discord_set_enabled", { enabled });
	} catch {
		/* The status is a courtesy; practice never depends on it. */
	}
}

/** Sets the status, or clears it with null. Never throws. */
export async function updateDiscord(payload: DiscordPayload | null): Promise<void> {
	if (!isTauri()) return;
	try {
		await invoke("discord_update", { payload });
	} catch {
		/* See above. */
	}
}
