import { isTauri } from "@tauri-apps/api/core";

/** A phone or tablet (Android, iOS), in the app or a mobile browser. */
export function isMobileDevice(): boolean {
	return /Android|iPhone|iPad|iPod/i.test(globalThis.navigator?.userAgent ?? "");
}

/** The desktop app: native window controls, window dragging and the desktop updater. */
export function isDesktopApp(): boolean {
	return isTauri() && !isMobileDevice();
}

/** Windows (the desktop app or a browser on it); other systems have other security settings. */
export function onWindows(userAgent = globalThis.navigator?.userAgent ?? ""): boolean {
	return /Windows/i.test(userAgent);
}

/** The Android app (as opposed to a mobile browser). */
export function isAndroidApp(): boolean {
	return isTauri() && /Android/i.test(globalThis.navigator?.userAgent ?? "");
}

/**
 * Android 13+ (API 33) shows its own "Copied" confirmation whenever an app writes to the
 * clipboard, so a second one from the app would be redundant. The Android app passes its real
 * API level; browsers' user agents report a frozen "Android 10", so there any Android counts
 * (nearly all phones in use run 13+, and the copy itself still works on older ones).
 */
export function systemConfirmsCopy(
	userAgent = globalThis.navigator?.userAgent ?? "",
	sdk = (globalThis as { __kanatypeAndroidSdk?: number }).__kanatypeAndroidSdk,
): boolean {
	if (typeof sdk === "number") return sdk >= 33;
	return /Android/i.test(userAgent);
}

/** The primary input is touch, where focusing a field opens the on-screen keyboard. */
export function touchFirst(): boolean {
	return globalThis.matchMedia?.("(pointer: coarse)").matches ?? false;
}

/**
 * Where this copy of the app was obtained. `direct` is the GitHub download and the web page; the
 * store builds are made with VITE_DISTRIBUTION=play or appstore. A store build offers no donation
 * links and no other way to pay: the stores' own rules and billing apply there.
 */
export type Distribution = "direct" | "play" | "appstore";

/**
 * Reads the build setting; anything other than `play` or `appstore`, including a missing value, is
 * `direct`.
 */
export function parseDistribution(raw: unknown): Distribution {
	return raw === "play" || raw === "appstore" ? raw : "direct";
}

/** What the current environment can do. Features and tips read these instead of sniffing the platform. */
export type Capabilities = {
	/** Running inside Tauri on Windows or Linux. */
	desktopApp: boolean;
	/** Running inside the Tauri Android app. */
	androidApp: boolean;
	/** Native window buttons, dragging and the window-state restore. */
	windowControls: boolean;
	/** Webview zoom levels and their shortcuts. */
	zoom: boolean;
	/** Discord Rich Presence (local IPC to the Discord desktop client). */
	discord: boolean;
	/** Connecting an AI assistant through MCP. */
	mcp: boolean;
	/** Automatic backup to a folder the learner picks (the desktop and Android apps). */
	autoBackup: boolean;
	/** The local database (history, text library). The browser build is a demo without it. */
	history: boolean;
	/** In-app update checks (the app contacts GitHub). */
	updates: boolean;
	/** Where this copy came from. */
	distribution: Distribution;
	/** Links to donate (Ko-fi and the like). Never in a store build. */
	donations: boolean;
	/** The KanaType Plus preview: what is planned, the banner and the interest message. */
	plusPreview: boolean;
};

/**
 * What `capabilities` is worked out from: whether this is the Tauri app, the user agent, and the
 * build's distribution ("direct" when absent).
 */
export type PlatformEnv = { tauri: boolean; userAgent: string; distribution?: Distribution };

/**
 * Reads the running environment: whether it is Tauri, the user agent (empty without `navigator`)
 * and the build's VITE_DISTRIBUTION.
 */
export function detectEnv(): PlatformEnv {
	return {
		tauri: isTauri(),
		userAgent: globalThis.navigator?.userAgent ?? "",
		distribution: parseDistribution(import.meta.env?.VITE_DISTRIBUTION),
	};
}

/**
 * What this environment can do, worked out from Tauri and the user agent. Pass an `env` to ask
 * about another platform; it defaults to the real one.
 */
export function capabilities(env: PlatformEnv = detectEnv()): Capabilities {
	const mobile = /Android|iPhone|iPad|iPod/i.test(env.userAgent);
	const desktopApp = env.tauri && !mobile;
	const distribution = env.distribution ?? "direct";
	return {
		desktopApp,
		androidApp: env.tauri && /Android/i.test(env.userAgent),
		windowControls: desktopApp,
		zoom: desktopApp,
		discord: desktopApp,
		mcp: desktopApp,
		history: env.tauri,
		autoBackup: env.tauri,
		updates: env.tauri,
		distribution,
		donations: distribution === "direct",
		// A store build shows no "coming soon" page: the stores want finished features.
		plusPreview: distribution === "direct",
	};
}
