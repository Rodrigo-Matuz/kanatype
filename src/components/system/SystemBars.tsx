import { invoke } from "@tauri-apps/api/core";
import { useTheme } from "next-themes";
import { useEffect } from "react";
import { isAndroidApp } from "@/lib/platform/platform";

/** Keeps Android's status and navigation bar icons readable on the app's current theme. */
export function SystemBars() {
	const { resolvedTheme } = useTheme();
	useEffect(() => {
		if (!resolvedTheme || !isAndroidApp()) return;
		invoke("plugin:android-system-bars|appearance", { dark: resolvedTheme === "dark" }).catch(
			() => {},
		);
	}, [resolvedTheme]);
	return null;
}
