import { expect, test } from "bun:test";
import { buildFeed, buildMobileFeed, cleanNotes, notesProblems } from "./release";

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
		{ name: "KanataType_1.4.0_x64-setup.exe", signature: "win\n" },
		{ name: "kanatype_1.4.0_amd64.AppImage", signature: "linux" },
	]);
	expect(feed.version).toBe("1.4.0");
	expect(feed.platforms["windows-x86_64"]).toEqual(feed.platforms["windows-x86_64-nsis"]);
	expect(feed.platforms["windows-x86_64-nsis"]).toEqual({
		url: "https://github.com/Rodrigo-Matuz/kanatype/releases/download/v1.4.0/KanataType_1.4.0_x64-setup.exe",
		signature: "win",
	});
	expect(feed.platforms["linux-x86_64-appimage"].signature).toBe("linux");
	expect(() => buildFeed("v1.4.0", "", "", [])).toThrow("-setup.exe");
});

test("the mobile feed points at this release's arm64 APK with its checksum and signature", () => {
	const feed = buildMobileFeed("v1.5.0", "## New", "2027-01-01T00:00:00Z", {
		name: "KanataType_1.5.0_arm64.apk",
		signature: "sig\n",
		size: 42,
		sha256: "b".repeat(64),
	});
	expect(feed).toEqual({
		version: "1.5.0",
		notes: "## New",
		pub_date: "2027-01-01T00:00:00Z",
		android: {
			url: "https://github.com/Rodrigo-Matuz/kanatype/releases/download/v1.5.0/KanataType_1.5.0_arm64.apk",
			size: 42,
			sha256: "b".repeat(64),
			signature: "sig",
		},
	});
	expect(() =>
		buildMobileFeed("v1.5.0", "", "", { name: "app.apk", signature: "", size: 1, sha256: "" }),
	).toThrow();
});
