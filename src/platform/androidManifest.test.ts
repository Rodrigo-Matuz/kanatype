import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

const manifest = readFileSync(
	new URL("../../src-tauri/gen/android/app/src/main/AndroidManifest.xml", import.meta.url),
	"utf8",
);

test("Android offers to keep the app's data when it is uninstalled from Settings", () => {
	expect(manifest).toMatch(/<application[^>]*android:hasFragileUserData="true"/);
});

test("the app's data stays on the device: no cloud backup and no device transfer", () => {
	expect(manifest).toMatch(/<application[^>]*android:allowBackup="false"/);
	// Android 12 and later ignore allowBackup for device transfer, and read these two files instead.
	for (const [attribute, file] of [
		["dataExtractionRules", "data_extraction_rules"],
		["fullBackupContent", "backup_rules"],
	]) {
		expect(manifest).toMatch(
			new RegExp(`<application[^>]*android:${attribute}="@xml/${file}"`),
		);
		const rules = readFileSync(
			new URL(
				`../../src-tauri/gen/android/app/src/main/res/xml/${file}.xml`,
				import.meta.url,
			),
			"utf8",
		);
		// Every place the app keeps data is excluded, and nothing is included back.
		for (const domain of ["root", "file", "database", "sharedpref", "external"]) {
			expect(rules, `${file} excludes ${domain}`).toContain(
				`<exclude domain="${domain}" path="." />`,
			);
		}
		expect(rules).not.toContain("<include");
		if (file === "data_extraction_rules") {
			expect(rules).toContain("<cloud-backup>");
			expect(rules).toContain("<device-transfer>");
			expect(rules.match(/<exclude /g)?.length).toBe(10);
		}
	}
});

test("the app is not locked to one orientation (the sideways layouts need it)", () => {
	expect(manifest).not.toContain("screenOrientation");
});
