import { useEffect, useMemo, useRef } from "react";
import { discordMode, discordStatus, discordStreak, usePreference } from "@/lib/core/preferences";
import { setDiscordEnabled, updateDiscord } from "@/lib/discord/client";
import { buildPresence, type PresenceActivity } from "@/lib/discord/payload";
import { capabilities } from "@/lib/platform/platform";

/**
 * Keeps the Discord status in step with what the learner is doing, while the switch in Settings
 * is on (desktop app only). Everything sent goes through `buildPresence`, the allow-list.
 */
export function useDiscordPresence(activity: PresenceActivity) {
	const supported = capabilities().discord;
	const [on] = usePreference(discordStatus);
	const [showMode] = usePreference(discordMode);
	const [showStreak] = usePreference(discordStreak);
	const startedAt = useRef(Date.now());
	const active = supported && on;

	useEffect(() => {
		if (!supported) return;
		if (on) startedAt.current = Date.now();
		void setDiscordEnabled(on);
	}, [supported, on]);

	const payload = useMemo(
		() =>
			active
				? buildPresence(activity, { showMode, showStreak, startedAt: startedAt.current })
				: null,
		[active, activity, showMode, showStreak],
	);
	const key = JSON.stringify(payload);
	// biome-ignore lint/correctness/useExhaustiveDependencies: the key stands for the payload
	useEffect(() => {
		if (active) void updateDiscord(payload);
	}, [active, key]);
}
