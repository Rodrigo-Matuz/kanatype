import { afterEach, expect, test } from "bun:test";
import { installFakeTauri } from "@/testing/fakeTauri";
import {
	androidKind,
	androidUpdateAdapter,
	isNewer,
	MOBILE_FEED,
	parseMobileFeed,
} from "./android";

const apk = {
	url: "https://github.com/Rodrigo-Matuz/kanatype/releases/download/v1.5.0/KanaType_1.5.0_arm64.apk",
	sha256: "a".repeat(64),
	size: 1234,
	signature: "c2ln",
};

test("store installs update through the store; sideloaded APKs update in the app", () => {
	expect(androidKind("com.android.vending")).toBe("android-store");
	expect(androidKind("com.google.android.packageinstaller")).toBe("android-apk");
	expect(androidKind(null)).toBe("android-apk");
});

test("mobile.json is validated before anything is downloaded", () => {
	const good = { version: "1.5.0", notes: "## New", android: apk };
	expect(parseMobileFeed(JSON.stringify(good)).android.size).toBe(1234);
	for (const bad of [
		{ ...good, version: "latest" },
		{ ...good, android: { ...apk, url: "https://evil.example/app.apk" } },
		{ ...good, android: { ...apk, sha256: "xyz" } },
		{ ...good, android: { ...apk, size: -1 } },
		{ version: "1.5.0" },
	]) {
		expect(() => parseMobileFeed(JSON.stringify(bad))).toThrow();
	}
});

test("only newer versions are offered", () => {
	expect(isNewer("1.5.0", "1.4.0")).toBe(true);
	expect(isNewer("1.10.0", "1.9.3")).toBe(true);
	expect(isNewer("1.5.0", "1.5.0")).toBe(false);
	expect(isNewer("1.4.9", "1.5.0")).toBe(false);
});

const FEED = JSON.stringify({
	version: "2.3.0",
	notes: "Notes",
	android: { ...apk, url: apk.url.replace("v1.5.0", "v2.3.0").replace("1.5.0", "2.3.0") },
});
const DOWNLOADED = {
	path: "/cache/updates/KanaType_2.3.0_arm64.apk",
	size: apk.size,
	sha256: apk.sha256,
};

let tauri: ReturnType<typeof installFakeTauri> | null = null;
afterEach(() => tauri?.restore());

/** The adapter with a fake runtime: `overrides` change what a command answers (or make it fail). */
function fake(overrides: Record<string, (args: unknown) => unknown> = {}) {
	tauri = installFakeTauri({
		"plugin:app|version": () => "2.2.1",
		"plugin:android-installer|fetch": () => ({ text: FEED }),
		"plugin:android-installer|download": () => DOWNLOADED,
		verify_update: () => undefined,
		"plugin:android-installer|install": () => undefined,
		...overrides,
	});
	return { adapter: androidUpdateAdapter(), tauri };
}

const progress = () => undefined;
const failing = (message: string) => () => {
	throw new Error(message);
};

test("an update downloads, is compared with the feed, verified, and only then installed, in that order", async () => {
	const { adapter, tauri } = fake();
	const offered = await adapter.check("android");
	expect(offered).toEqual({ version: "2.3.0", currentVersion: "2.2.1", notes: "Notes" });
	await adapter.install(progress);
	expect(tauri.commands().filter((cmd) => !cmd.startsWith("plugin:app"))).toEqual([
		"plugin:android-installer|fetch",
		"plugin:android-installer|download",
		"verify_update",
		"plugin:android-installer|install",
	]);
	const call = (cmd: string) => tauri.calls.find((entry) => entry.cmd === cmd)?.args;
	expect(call("plugin:android-installer|fetch")).toEqual({ url: MOBILE_FEED });
	// The download is capped at the size the feed promised, and told where to put the file.
	expect(call("plugin:android-installer|download")).toMatchObject({
		url: expect.stringContaining("/v2.3.0/KanaType_2.3.0_arm64.apk"),
		name: "KanaType_2.3.0_arm64.apk",
		maxBytes: apk.size,
	});
	expect(call("verify_update")).toEqual({ path: DOWNLOADED.path, signature: apk.signature });
	expect(call("plugin:android-installer|install")).toEqual({ path: DOWNLOADED.path });
});

test("a download of the wrong size or the wrong SHA-256 is refused before anything is verified or installed", async () => {
	for (const wrong of [{ size: apk.size + 1 }, { sha256: "b".repeat(64) }]) {
		const { adapter, tauri } = fake({
			"plugin:android-installer|download": () => ({ ...DOWNLOADED, ...wrong }),
		});
		await adapter.check("android");
		await expect(adapter.install(progress)).rejects.toThrow("does not match the release");
		expect(tauri.commands()).not.toContain("verify_update");
		expect(tauri.commands()).not.toContain("plugin:android-installer|install");
		tauri.restore();
	}
});

test("a signature that does not verify means the installer is never opened", async () => {
	const { adapter, tauri } = fake({
		verify_update: failing("The update's signature is not valid"),
	});
	await adapter.check("android");
	await expect(adapter.install(progress)).rejects.toThrow("signature is not valid");
	expect(tauri.commands()).toContain("verify_update");
	expect(tauri.commands()).not.toContain("plugin:android-installer|install");
});

test("installing without a checked update, or after a check found none, does nothing", async () => {
	const { adapter, tauri } = fake();
	await expect(adapter.install(progress)).rejects.toThrow("No update was checked");
	expect(tauri.commands()).toEqual([]);
	// The same version as installed: nothing is offered, so there is nothing to install.
	const current = fake({ "plugin:app|version": () => "2.3.0" });
	expect(await current.adapter.check("android")).toBeNull();
	await expect(current.adapter.install(progress)).rejects.toThrow("No update was checked");
	expect(current.tauri.commands()).not.toContain("plugin:android-installer|download");
});

test("a feed that is not valid is rejected at the check, before any download", async () => {
	const { adapter, tauri } = fake({
		"plugin:android-installer|fetch": () => ({ text: JSON.stringify({ version: "9.9.9" }) }),
	});
	await expect(adapter.check("android")).rejects.toThrow("Invalid mobile.json");
	expect(tauri.commands()).not.toContain("plugin:android-installer|download");
});

test("the permission and the install source are read from the plugin", async () => {
	const { adapter } = fake({
		"plugin:android-installer|source": () => ({ installer: "com.android.vending" }),
		"plugin:android-installer|allowed": () => ({ value: false }),
		"plugin:android-installer|allow": () => undefined,
	});
	expect(await adapter.installKind()).toBe("android-store");
	expect(await adapter.installPermission?.granted()).toBe(false);
	await adapter.installPermission?.request();
});
