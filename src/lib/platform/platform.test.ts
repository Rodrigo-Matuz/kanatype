import { expect, test } from "bun:test";
import { capabilities, parseDistribution, systemConfirmsCopy } from "./platform";

const android =
	"Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36";

test("the Android app trusts its real API level: 33 (Android 13) and up confirm copies", () => {
	expect(systemConfirmsCopy(android, 33)).toBe(true);
	expect(systemConfirmsCopy(android, 36)).toBe(true);
	expect(systemConfirmsCopy(android, 32)).toBe(false);
	expect(systemConfirmsCopy(android, 24)).toBe(false);
});

test("browsers on Android count as confirming (their user agent hides the version)", () => {
	expect(systemConfirmsCopy(android, undefined)).toBe(true);
	expect(
		systemConfirmsCopy("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0", undefined),
	).toBe(false);
	expect(
		systemConfirmsCopy("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)", undefined),
	).toBe(false);
});

const windows = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0";

test("desktop app capabilities: window controls, zoom, Discord, MCP, history, updates", () => {
	expect(capabilities({ tauri: true, userAgent: windows })).toEqual({
		desktopApp: true,
		androidApp: false,
		windowControls: true,
		zoom: true,
		discord: true,
		mcp: true,
		history: true,
		autoBackup: true,
		updates: true,
		distribution: "direct",
		donations: true,
		plusPreview: true,
	});
});

test("the Android app has history and updates but no desktop-only features", () => {
	const caps = capabilities({ tauri: true, userAgent: android });
	expect(caps.androidApp).toBe(true);
	expect(caps.history && caps.updates && caps.autoBackup).toBe(true);
	expect(caps.windowControls || caps.zoom || caps.discord || caps.mcp).toBe(false);
});

test("a browser is a demo: no history, updates or native features, even on desktop", () => {
	for (const userAgent of [windows, android]) {
		const { distribution, donations, plusPreview, ...native } = capabilities({
			tauri: false,
			userAgent,
		});
		expect(Object.values(native).some(Boolean)).toBe(false);
		// The web page is a direct copy: it may show the Plus preview and a support link.
		expect(distribution).toBe("direct");
		expect(donations && plusPreview).toBe(true);
	}
});

test("a store build offers no donation links and no Plus preview; an unknown value means direct", () => {
	for (const distribution of ["play", "appstore"] as const) {
		const caps = capabilities({ tauri: true, userAgent: android, distribution });
		expect(caps.distribution).toBe(distribution);
		expect(caps.donations).toBe(false);
		expect(caps.plusPreview).toBe(false);
	}
	const direct = capabilities({ tauri: true, userAgent: android, distribution: "direct" });
	expect(direct.donations && direct.plusPreview).toBe(true);
	expect(capabilities({ tauri: false, userAgent: windows }).donations).toBe(true);
	expect(parseDistribution("play")).toBe("play");
	expect(parseDistribution("appstore")).toBe("appstore");
	for (const raw of [undefined, null, "", "PLAY", "direct", 3]) {
		expect(parseDistribution(raw)).toBe("direct");
	}
});
