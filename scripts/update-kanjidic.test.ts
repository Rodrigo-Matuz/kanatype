import { expect, test } from "bun:test";
import { gzipSync } from "node:zlib";
import { readHeader, summarize, unpack, withReleaseLine } from "./update-kanjidic";

test("reads the version from a KANJIDIC2 header and rejects other files", () => {
	const xml =
		"<kanjidic2><header><file_version>4</file_version><database_version>2026-339</database_version><date_of_creation>2026-12-05</date_of_creation></header>";
	expect(readHeader(xml)).toEqual({ databaseVersion: "2026-339", created: "2026-12-05" });
	expect(() => readHeader("<html>Not found</html>")).toThrow();
	expect(() => readHeader("<kanjidic2><header></header>")).toThrow();
});

const header = (version: string, created = "2026-12-05") =>
	`<kanjidic2><header><file_version>4</file_version><database_version>${version}</database_version><date_of_creation>${created}</date_of_creation></header>`;

test("a header whose version or date is not in EDRDG's format is rejected", () => {
	expect(readHeader(header("2027-001", "2027-01-01"))).toEqual({
		databaseVersion: "2027-001",
		created: "2027-01-01",
	});
	for (const version of [
		"2026-339\nversion=evil",
		"2026-339\n",
		"$&",
		"$1-123",
		"2026-3390",
		"26-339",
		"main; rm -rf",
		" 2026-339",
		"../2026-339",
	]) {
		expect(() => readHeader(header(version))).toThrow("database_version");
	}
	for (const created of ["2026-12-05\nx=1", "$&", "2026-1-5", "yesterday", "2026-12-05T00:00"]) {
		expect(() => readHeader(header("2026-339", created))).toThrow("date_of_creation");
	}
});

test("a version with replacement patterns is written into RELEASE.md as plain text", () => {
	const notes = "# Notes\n\n## Changed\n\n- Something.\n";
	const out = withReleaseLine(notes, "$&-$1-$`");
	expect(out).toContain("(version $&-$1-$`)");
	expect(out).toContain("- Something.");
	expect(out.match(/## Changed/g)).toHaveLength(1);
});

test("an archive that unpacks to more than the limit is refused", () => {
	const archive = gzipSync(Buffer.from("<kanjidic2>".repeat(10_000)));
	expect(unpack(archive).length).toBe(110_000);
	expect(unpack(archive, 110_000).length).toBe(110_000);
	expect(() => unpack(archive, 1_000)).toThrow();
});

test("summarizes changed meanings, readings and Portuguese glosses", () => {
	const kanji = (k: string, meanings: string[], on: string[] = []) => ({
		kanji: k,
		meanings,
		onReadings: on,
		kunReadings: [],
	});
	const changes = summarize(
		{
			curriculum: [kanji("日", ["day"], ["ニチ"]), kanji("一", ["one"])],
			portuguese: { 日: ["dia"], 人: ["pessoa"] },
		},
		{
			curriculum: [kanji("日", ["day", "sun"], ["ニチ"]), kanji("一", ["one"], ["イチ"])],
			portuguese: { 日: ["dia", "sol"], 一: ["um"] },
		},
	);
	expect(changes).toEqual({
		meanings: ["日"],
		readings: ["一"],
		portuguese: { added: ["一"], removed: ["人"], changed: ["日"] },
	});
});

test("adds one release line and replaces it on later updates", () => {
	const notes = "## New\n\n## Changed\n\n- **Other.** Something.\n\n## Fixes\n";
	const first = withReleaseLine(notes, "2026-339");
	expect(first).toContain("## Changed\n\n- **Kanji data updated** to the latest KANJIDIC2");
	expect(first).toContain("(version 2026-339)");
	expect(first).toContain("- **Other.** Something.");
	const second = withReleaseLine(first, "2027-010");
	expect(second.match(/Kanji data updated/g)).toHaveLength(1);
	expect(second).toContain("(version 2027-010)");
	expect(() => withReleaseLine("## New\n", "x")).toThrow();
});
