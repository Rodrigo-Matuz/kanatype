import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	buildFeed,
	buildMobileFeed,
	cleanNotes,
	notesProblems,
	publishFeed,
	setVersion,
} from "./release";

test("empty sections are dropped and only New/Changed/Fixes are allowed", () => {
	const notes = "## New\n\n- Thing\n\n## Changed\n\n## Fixes\n\n- Bug\n";
	expect(cleanNotes(notes)).toBe("## New\n\n- Thing\n\n## Fixes\n\n- Bug\n");
	expect(notesProblems(notes)).toEqual([]);
	expect(notesProblems("## Fixes\n\n- Only fixes\n")).toEqual([]);
	expect(notesProblems("## Fixed\n\n- Typo\n")).toEqual(["unknown sections: Fixed"]);
	expect(notesProblems("# 1.4.0\n\n## New\n\n- A\n")).toHaveLength(1);
	expect(notesProblems("## New\n\n## Fixes\n")).toEqual(["add at least one item"]);
});

test("the repository's RELEASE.md is well formed", async () => {
	// Right after a release the file is reset to empty sections, so "no items" is allowed here;
	// the release workflow's verify job (`release.ts notes`) still refuses to release without items.
	const problems = notesProblems(await Bun.file("RELEASE.md").text());
	expect(problems.filter((problem) => problem !== "add at least one item")).toEqual([]);
});

test("the feed has the NSIS entry, a Windows alias and the AppImage", () => {
	const feed = buildFeed("v1.4.0", "## New", "2026-12-04T00:00:00Z", [
		{ name: "KanaType_1.4.0_x64-setup.exe", signature: "win\n" },
		{ name: "kanatype_1.4.0_amd64.AppImage", signature: "linux" },
	]);
	expect(feed.version).toBe("1.4.0");
	expect(feed.platforms["windows-x86_64"]).toEqual(feed.platforms["windows-x86_64-nsis"]);
	expect(feed.platforms["windows-x86_64-nsis"]).toEqual({
		url: "https://github.com/Rodrigo-Matuz/kanatype/releases/download/v1.4.0/KanaType_1.4.0_x64-setup.exe",
		signature: "win",
	});
	expect(feed.platforms["linux-x86_64-appimage"].signature).toBe("linux");
	expect(() => buildFeed("v1.4.0", "", "", [])).toThrow("-setup.exe");
});

test("the mobile feed points at this release's arm64 APK with its checksum and signature", () => {
	const feed = buildMobileFeed("v1.5.0", "## New", "2027-01-01T00:00:00Z", {
		name: "KanaType_1.5.0_arm64.apk",
		signature: "sig\n",
		size: 42,
		sha256: "b".repeat(64),
	});
	expect(feed).toEqual({
		version: "1.5.0",
		notes: "## New",
		pub_date: "2027-01-01T00:00:00Z",
		android: {
			url: "https://github.com/Rodrigo-Matuz/kanatype/releases/download/v1.5.0/KanaType_1.5.0_arm64.apk",
			size: 42,
			sha256: "b".repeat(64),
			signature: "sig",
		},
	});
	expect(() =>
		buildMobileFeed("v1.5.0", "", "", { name: "app.apk", signature: "", size: 1, sha256: "" }),
	).toThrow();
});

const FILES = [
	"package.json",
	"src-tauri/tauri.conf.json",
	"src-tauri/Cargo.toml",
	"src-tauri/Cargo.lock",
];

/** A copy of the four manifests, so the real ones are never touched. */
function manifestCopy() {
	const root = mkdtempSync(join(tmpdir(), "kanatype-version-"));
	mkdirSync(join(root, "src-tauri"));
	for (const file of FILES) cpSync(file, join(root, file));
	return root;
}

test("setVersion writes the new version into all four manifests and nothing else", () => {
	const root = manifestCopy();
	try {
		const before = Object.fromEntries(
			FILES.map((f) => [f, readFileSync(join(root, f), "utf8")]),
		);
		setVersion("9.8.7", root);
		const read = (file: string) => readFileSync(join(root, file), "utf8");
		expect(JSON.parse(read("package.json")).version).toBe("9.8.7");
		expect(JSON.parse(read("src-tauri/tauri.conf.json")).version).toBe("9.8.7");
		expect(read("src-tauri/Cargo.toml")).toMatch(/^version = "9\.8\.7"/m);
		expect(read("src-tauri/Cargo.lock")).toMatch(/name = "kanatype"\r?\nversion = "9\.8\.7"/);
		// Only the version changed: undoing it gives back the original files, byte for byte.
		const current = JSON.parse(before["package.json"]).version as string;
		for (const file of FILES) {
			expect(read(file).split("9.8.7").join(current), file).toBe(before[file]);
		}
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("setVersion refuses something that is not x.y.z, and a manifest with no version", () => {
	const root = manifestCopy();
	try {
		for (const bad of ["1.2", "v1.2.3", "1.2.3-beta", "1.2.3\n"]) {
			expect(() => setVersion(bad, root)).toThrow("Not a version");
		}
		writeFileSync(join(root, "src-tauri/Cargo.toml"), '[package]\nname = "kanatype"\n');
		expect(() => setVersion("1.2.3", root)).toThrow("No version found in src-tauri/Cargo.toml");
	} finally {
		rmSync(root, { recursive: true, force: true });
	}
});

test("publishFeed builds both feeds from the release's signatures and APK and uploads them together", async () => {
	const apk = Buffer.from("pretend this is an apk");
	const calls: string[][] = [];
	const uploaded: Record<string, unknown> = {};
	const run = async (...args: string[]): Promise<string> => {
		calls.push(args);
		if (args[1] === "view") {
			return JSON.stringify({
				body: "## New\n\n- Something.\n",
				publishedAt: "",
				createdAt: "2026-12-18T10:00:00Z",
			});
		}
		if (args[1] === "download") {
			const dir = args[args.indexOf("--dir") + 1];
			const sig = (name: string) =>
				writeFileSync(join(dir, `${name}.sig`), `sig-of-${name}\n`);
			for (const name of ["KanaType_2.3.0_x64-setup.exe", "KanaType_2.3.0_amd64.AppImage"])
				sig(name);
			writeFileSync(join(dir, "KanaType_2.3.0_arm64.apk"), apk);
			sig("KanaType_2.3.0_arm64.apk");
			return "";
		}
		if (args[1] === "upload") {
			for (const path of args.slice(3).filter((arg) => arg.endsWith(".json"))) {
				uploaded[path.split(/[\\/]/).pop() as string] = JSON.parse(
					readFileSync(path, "utf8"),
				);
			}
			return "";
		}
		throw new Error(`unexpected gh ${args.join(" ")}`);
	};
	await publishFeed("v2.3.0", run);

	expect(calls.map((call) => call.slice(0, 2).join(" "))).toEqual([
		"release view",
		"release download",
		"release upload",
	]);
	expect(calls[2].slice(0, 3)).toEqual(["release", "upload", "v2.3.0"]);
	expect(calls[2]).toContain("--clobber");
	const latest = uploaded["latest.json"] as {
		version: string;
		pub_date: string;
		platforms: Record<string, { signature: string }>;
	};
	const mobile = uploaded["mobile.json"] as {
		version: string;
		android: { size: number; sha256: string; signature: string };
	};
	expect(latest.version).toBe("2.3.0");
	// A draft has no publish date yet, so the creation date stands in.
	expect(latest.pub_date).toBe("2026-12-18T10:00:00Z");
	expect(latest.platforms["windows-x86_64-nsis"].signature).toBe(
		"sig-of-KanaType_2.3.0_x64-setup.exe",
	);
	expect(mobile.version).toBe("2.3.0");
	expect(mobile.android).toMatchObject({
		size: apk.length,
		sha256: createHash("sha256").update(apk).digest("hex"),
		signature: "sig-of-KanaType_2.3.0_arm64.apk",
	});
});

test("publishFeed fails, uploading nothing, when the release has no arm64 APK", async () => {
	const calls: string[][] = [];
	const run = async (...args: string[]): Promise<string> => {
		calls.push(args);
		if (args[1] === "view")
			return JSON.stringify({ body: "", createdAt: "2026-12-18T10:00:00Z" });
		if (args[1] === "download") {
			const dir = args[args.indexOf("--dir") + 1];
			for (const name of ["KanaType_2.3.0_x64-setup.exe", "KanaType_2.3.0_amd64.AppImage"]) {
				writeFileSync(join(dir, `${name}.sig`), "sig\n");
			}
		}
		return "";
	};
	await expect(publishFeed("v2.3.0", run)).rejects.toThrow("No *_arm64.apk");
	expect(calls.some((call) => call[1] === "upload")).toBe(false);
});
