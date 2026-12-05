import { expect, test } from "bun:test";
import { readHeader, summarize, withReleaseLine } from "./update-kanjidic";

test("reads the version from a KANJIDIC2 header and rejects other files", () => {
	const xml =
		"<kanjidic2><header><file_version>4</file_version><database_version>2026-339</database_version><date_of_creation>2026-12-05</date_of_creation></header>";
	expect(readHeader(xml)).toEqual({ databaseVersion: "2026-339", created: "2026-12-05" });
	expect(() => readHeader("<html>Not found</html>")).toThrow();
	expect(() => readHeader("<kanjidic2><header></header>")).toThrow();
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
