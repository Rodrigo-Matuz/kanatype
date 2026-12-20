import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

// The Kotlin InstallerPlugin cannot run in bun, so these pin the guards in its source (the Rust half
// is tested in src-tauri/src/update/mobile.rs). A device run is the real check.
const kotlin = readFileSync(
	new URL(
		"../../../src-tauri/gen/android/app/src/main/java/me/matuz/kanatype/InstallerPlugin.kt",
		import.meta.url,
	),
	"utf8",
);
const adapter = readFileSync(new URL("./android.ts", import.meta.url), "utf8");

/** The body of one `fun name(invoke: Invoke)` command, up to the next command. */
function command(name: string): string {
	const start = kotlin.indexOf(`fun ${name}(invoke: Invoke)`);
	expect(start).toBeGreaterThan(-1);
	const next = kotlin.indexOf("@Command", start);
	return kotlin.slice(start, next === -1 ? undefined : next);
}

test("fetch reads the feed in pieces and stops at 256 KB instead of reading it all first", () => {
	const fetch = command("fetch");
	expect(fetch).not.toContain("readBytes()");
	expect(fetch).toContain("MAX_FEED_BYTES");
	expect(kotlin).toContain("private const val MAX_FEED_BYTES = 256 * 1024");
});

test("download is told the expected size and stops, deleting the partial file, when it is exceeded", () => {
	const download = command("download");
	expect(download).toContain("args.maxBytes <= 0");
	expect(download).toContain("total > args.maxBytes");
	expect(download).toContain("received > args.maxBytes");
	expect(download).toContain("file.delete()");
	expect(adapter).toContain("maxBytes: android.size");
});

test("install only opens a file that Rust verified and that is still the same bytes", () => {
	const install = command("install");
	expect(install).toContain("verified[file.absolutePath]");
	expect(install).toContain("sha256(file)");
	const mark = command("markVerified");
	expect(mark).toContain("downloaded[args.path]");
	expect(mark).toContain("verified[args.path] = sha");
});

test("the JavaScript still downloads, then verifies, then installs", () => {
	const order = ['"download"', '"verify_update"', 'plugin("install"'].map((needle) =>
		adapter.indexOf(needle),
	);
	expect(order.every((index) => index > -1)).toBe(true);
	expect(order).toEqual([...order].sort((a, b) => a - b));
});

test("the allow-list rejects `..` and `.` path segments, decoded", () => {
	expect(kotlin).toContain("uri.pathSegments.any");
	expect(kotlin).toContain('it == ".."');
	expect(kotlin).toContain('uri.host == "github.com"');
});
