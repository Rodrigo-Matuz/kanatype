import { expect, test } from "bun:test";
import { systemConfirmsCopy } from "./platform";

test("only Android 13 and newer confirm copies themselves", () => {
	const android = (version: string) =>
		`Mozilla/5.0 (Linux; Android ${version}; Pixel 7) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36`;
	expect(systemConfirmsCopy(android("13"))).toBe(true);
	expect(systemConfirmsCopy(android("16"))).toBe(true);
	expect(systemConfirmsCopy(android("12"))).toBe(false);
	expect(systemConfirmsCopy(android("7.0"))).toBe(false);
	expect(systemConfirmsCopy("Mozilla/5.0 (Windows NT 10.0; Win64; x64) Edg/131.0")).toBe(false);
	expect(systemConfirmsCopy("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X)")).toBe(
		false,
	);
});
