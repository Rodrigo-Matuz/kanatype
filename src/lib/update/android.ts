import { getVersion } from "@tauri-apps/api/app";
import { Channel, invoke } from "@tauri-apps/api/core";
import type { InstallKind, UpdateAdapter } from "./updater";

/**
 * Android (GitHub APK) adapter. The Kotlin InstallerPlugin fetches mobile.json, downloads the
 * APK into the app's private cache and opens Android's install prompt; Rust verifies the APK's
 * updater signature first. Android always asks the user to confirm, and rejects an APK signed
 * with a different key than the installed app.
 */
export const MOBILE_FEED =
	"https://github.com/Rodrigo-Matuz/kanatype/releases/latest/download/mobile.json";

/** Installers that are app stores: those installs update through the store. */
const STORES = new Set([
	"com.android.vending",
	"com.amazon.venezia",
	"com.sec.android.app.samsungapps",
	"com.huawei.appmarket",
	"com.xiaomi.market",
	"org.fdroid.fdroid",
]);

/**
 * `android-store` when the installer package is a known app store, otherwise `android-apk` (also
 * when the installer is unknown).
 */
export function androidKind(installer: string | null | undefined): InstallKind {
	return installer && STORES.has(installer) ? "android-store" : "android-apk";
}

/**
 * The checked content of `mobile.json`, the Android update feed (`MOBILE_FEED`): the newest
 * version, its notes, and the APK's download address, sha256, size and updater signature.
 * `parseMobileFeed` makes it.
 */
export type MobileFeed = {
	version: string;
	notes: string;
	android: { url: string; sha256: string; size: number; signature: string };
};

/**
 * Parses and checks the text of mobile.json. Throws on text that is not JSON, and throws `Invalid
 * mobile.json` when the version is not x.y.z, the URL is not a download from this project's GitHub
 * releases, or the sha256, size or signature is malformed. `notes` is empty when absent.
 */
export function parseMobileFeed(text: string): MobileFeed {
	const feed = JSON.parse(text);
	const apk = feed?.android;
	if (
		typeof feed?.version !== "string" ||
		!/^\d+\.\d+\.\d+$/.test(feed.version) ||
		typeof apk?.url !== "string" ||
		!apk.url.startsWith("https://github.com/Rodrigo-Matuz/kanatype/releases/download/") ||
		!/^[0-9a-f]{64}$/.test(apk.sha256) ||
		!Number.isSafeInteger(apk.size) ||
		apk.size <= 0 ||
		typeof apk.signature !== "string"
	) {
		throw new Error("Invalid mobile.json");
	}
	return {
		version: feed.version,
		notes: typeof feed.notes === "string" ? feed.notes : "",
		android: { url: apk.url, sha256: apk.sha256, size: apk.size, signature: apk.signature },
	};
}

/** Whether `next` is a newer x.y.z version than `current`. */
export function isNewer(next: string, current: string): boolean {
	const parse = (version: string) => version.split(/[.+-]/).slice(0, 3).map(Number);
	const [a, b] = [parse(next), parse(current)];
	for (let index = 0; index < 3; index++) {
		if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) > (b[index] ?? 0);
	}
	return false;
}

/** Calls a command of the Android installer plugin. */
const plugin = <T>(command: string, args?: Record<string, unknown>) =>
	invoke<T>(`plugin:android-installer|${command}`, args);

/**
 * The update adapter for Android. `check` remembers the newer feed it found, and `install` throws
 * if nothing was checked, if the download's size or sha256 differs from the feed, or if the
 * signature check fails, all before the install prompt.
 */
export function androidUpdateAdapter(): UpdateAdapter {
	let pending: MobileFeed | null = null;
	return {
		async installKind() {
			const { installer } = await plugin<{ installer: string | null }>("source");
			return androidKind(installer);
		},
		async check() {
			const { text } = await plugin<{ text: string }>("fetch", { url: MOBILE_FEED });
			const feed = parseMobileFeed(text);
			const currentVersion = await getVersion();
			pending = isNewer(feed.version, currentVersion) ? feed : null;
			return pending ? { version: feed.version, currentVersion, notes: feed.notes } : null;
		},
		async install(onProgress) {
			if (!pending) throw new Error("No update was checked");
			const { android, version } = pending;
			const progress = new Channel<{ fraction: number }>();
			progress.onmessage = ({ fraction }) => onProgress(fraction);
			onProgress(null);
			const file = await plugin<{ path: string; size: number; sha256: string }>("download", {
				url: android.url,
				name: `KanaType_${version}_arm64.apk`,
				maxBytes: android.size,
				onProgress: progress,
			});
			if (file.size !== android.size || file.sha256 !== android.sha256) {
				throw new Error("The download does not match the release");
			}
			await invoke("verify_update", { path: file.path, signature: android.signature });
			await plugin("install", { path: file.path });
		},
		installPermission: {
			granted: async () => (await plugin<{ value: boolean }>("allowed")).value,
			request: () => plugin("allow"),
		},
	};
}
