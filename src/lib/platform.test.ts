import { expect, test } from "bun:test";
import { capabilities, systemConfirmsCopy } from "./platform";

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
		updates: true,
	});
});

test("the Android app has history and updates but no desktop-only features", () => {
	const caps = capabilities({ tauri: true, userAgent: android });
	expect(caps.androidApp).toBe(true);
	expect(caps.history && caps.updates).toBe(true);
	expect(caps.windowControls || caps.zoom || caps.discord || caps.mcp).toBe(false);
});

test("a browser is a demo: no history, updates or native features, even on desktop", () => {
	for (const userAgent of [windows, android]) {
		const caps = capabilities({ tauri: false, userAgent });
		expect(Object.values(caps).some(Boolean)).toBe(false);
	}
});
