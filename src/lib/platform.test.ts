import { expect, test } from "bun:test";
import { systemConfirmsCopy } from "./platform";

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
