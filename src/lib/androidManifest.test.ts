import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const manifest = readFileSync(
	new URL("../../src-tauri/gen/android/app/src/main/AndroidManifest.xml", import.meta.url),
	"utf8",
);

test("Android offers to keep the app's data when it is uninstalled from Settings", () => {
	expect(manifest).toMatch(/<application[^>]*android:hasFragileUserData="true"/);
});

test("the app is not locked to one orientation (the sideways layouts need it)", () => {
	expect(manifest).not.toContain("screenOrientation");
});
