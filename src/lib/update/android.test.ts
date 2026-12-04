import { expect, test } from "bun:test";
import { androidKind, isNewer, parseMobileFeed } from "./android";

const apk = {
	url: "https://github.com/Rodrigo-Matuz/kanatype/releases/download/v1.5.0/KanataType_1.5.0_arm64.apk",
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
