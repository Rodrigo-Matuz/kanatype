import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";
import {
	type Deps,
	KANJIDIC_URL,
	readHeader,
	run,
	summarize,
	unpack,
	withReleaseLine,
} from "./update-kanjidic";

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

// --- The whole update, with the repository, the network and the generator replaced by stand-ins ---

const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const entry = (kanji: string, meaning: string, on = "ニチ") =>
	`<character><literal>${kanji}</literal><reading_meaning><rmgroup><reading r_type="ja_on">${on}</reading><meaning>${meaning}</meaning></rmgroup></reading_meaning></character>`;
const dictionary = (version: string, created: string, ...entries: string[]) =>
	gzipSync(Buffer.from(`${header(version, created)}${entries.join("")}</kanjidic2>`));

const OLD_ARCHIVE = dictionary("2026-339", "2026-12-05", entry("日", "day"), entry("犬", "dog"));
const curriculum = (meaning: string) =>
	JSON.stringify([
		{ kanji: "日", meanings: [meaning], onReadings: ["ニチ"], kunReadings: [] },
		{ kanji: "犬", meanings: ["dog"], onReadings: ["ニチ"], kunReadings: [] },
	]);

/** A tiny repository in memory, a recording of what happened, and the pieces `run` needs. */
function setup(options: { download?: () => Promise<Uint8Array>; inGitHubActions?: boolean } = {}) {
	const files = new Map<string, string | Uint8Array>([
		[
			"data/sources/manifest.json",
			JSON.stringify({
				"kanjidic2.xml.gz": {
					url: KANJIDIC_URL,
					sha256: sha(OLD_ARCHIVE),
					databaseVersion: "2026-339",
					created: "2026-12-05",
				},
			}),
		],
		["data/sources/jlpt.tsv", "5\t日\n4\t犬\n"],
		["docs/DATA_SOURCES.md", `sha ${sha(OLD_ARCHIVE)} and version \`2026-339\`\n`],
		["src/data/jlpt/curriculum.json", curriculum("day")],
		["src/data/jlpt/pt-meanings.json", "{}"],
		["RELEASE.md", "# Notes\n\n## Changed\n\n- Something.\n"],
	]);
	const before = new Map(files);
	const outputs: Record<string, string>[] = [];
	const logs: string[] = [];
	const errors: string[] = [];
	const written: string[] = [];
	let generated = 0;
	let summary: string | undefined;
	let regenerate: (files: Map<string, string | Uint8Array>) => void = () => undefined;
	const deps: Deps = {
		download: options.download ?? (async () => OLD_ARCHIVE),
		read: (relative) => {
			const value = files.get(relative);
			if (typeof value !== "string") throw new Error(`no such file: ${relative}`);
			return value;
		},
		write: (relative, data) => {
			written.push(relative);
			files.set(relative, data);
		},
		generate: () => {
			generated++;
			regenerate(files);
			return true;
		},
		output: (values) => outputs.push(values),
		log: (message) => logs.push(message),
		error: (message) => errors.push(message),
		inGitHubActions: options.inGitHubActions ?? true,
		saveSummary: (text) => {
			summary = text;
		},
	};
	return {
		deps,
		files,
		before,
		outputs,
		logs,
		errors,
		written,
		generated: () => generated,
		summary: () => summary,
		onGenerate: (fn: typeof regenerate) => {
			regenerate = fn;
		},
	};
}

test("an unreachable server is reported without failing in GitHub Actions, and fails on a laptop", async () => {
	const down = async () => {
		throw new Error("403");
	};
	const ci = setup({ download: down });
	expect(await run(ci.deps)).toBe(0);
	expect(ci.outputs).toEqual([{ changed: "false", unreachable: "true" }]);
	expect(ci.errors[0]).toContain("Couldn't download");
	expect(ci.written).toEqual([]);
	const local = setup({ download: down, inGitHubActions: false });
	expect(await run(local.deps)).toBe(1);
	expect(local.outputs).toEqual([{ changed: "false", unreachable: "true" }]);
});

test("the same file as the pinned one changes nothing", async () => {
	const repo = setup();
	expect(await run(repo.deps)).toBe(0);
	expect(repo.outputs).toEqual([{ changed: "false" }]);
	expect(repo.logs).toEqual(["KANJIDIC2 2026-339 is current"]);
	expect(repo.written).toEqual([]);
	expect(repo.generated()).toBe(0);
});

test("a new file is stored, pinned, documented and regenerated, and a visible change is noted for release", async () => {
	const fresh = dictionary("2026-352", "2026-12-18", entry("日", "day; sun"), entry("犬", "dog"));
	const repo = setup({ download: async () => fresh });
	repo.onGenerate((files) => files.set("src/data/jlpt/curriculum.json", curriculum("day; sun")));
	expect(await run(repo.deps)).toBe(0);

	expect(repo.files.get("data/sources/kanjidic2.xml.gz")).toEqual(fresh);
	const manifest = JSON.parse(repo.files.get("data/sources/manifest.json") as string);
	expect(manifest["kanjidic2.xml.gz"]).toEqual({
		url: KANJIDIC_URL,
		sha256: sha(fresh),
		databaseVersion: "2026-352",
		created: "2026-12-18",
	});
	expect(repo.files.get("docs/DATA_SOURCES.md")).toBe(
		`sha ${sha(fresh)} and version \`2026-352\`\n`,
	);
	// The generator runs after the snapshot is in place, then RELEASE.md gets its line.
	expect(repo.written.indexOf("data/sources/kanjidic2.xml.gz")).toBeLessThan(
		repo.written.indexOf("RELEASE.md"),
	);
	expect(repo.generated()).toBe(1);
	expect(repo.files.get("RELEASE.md")).toContain("(version 2026-352)");
	expect(repo.summary()).toContain("English meanings: 1 (日)");
	expect(repo.summary()).toContain("RELEASE.md gets a line about it.");
	expect(repo.outputs).toEqual([{ changed: "true", version: "2026-352" }]);
});

test("a new file that changes none of the app's kanji updates the snapshot but not RELEASE.md", async () => {
	const fresh = dictionary(
		"2026-352",
		"2026-12-18",
		entry("日", "day"),
		entry("犬", "dog"),
		entry("猫", "cat"),
	);
	const repo = setup({ download: async () => fresh });
	expect(await run(repo.deps)).toBe(0);
	expect(repo.written).toContain("data/sources/kanjidic2.xml.gz");
	expect(repo.written).not.toContain("RELEASE.md");
	expect(repo.files.get("RELEASE.md")).toBe(repo.before.get("RELEASE.md"));
	expect(repo.summary()).toContain("None of the app's kanji change");
	expect(repo.outputs).toEqual([{ changed: "true", version: "2026-352" }]);
});

test("a file that is wrong is refused before anything is written", async () => {
	// It lacks 犬, which the level list needs (the curriculum cannot be built without it).
	const lacking = dictionary("2026-352", "2026-12-18", entry("日", "day"));
	const repo = setup({ download: async () => lacking });
	await expect(run(repo.deps)).rejects.toThrow("Missing dictionary entry for 犬");
	expect(repo.written).toEqual([]);
	expect(repo.generated()).toBe(0);

	// Its header is not in EDRDG's format.
	const odd = dictionary("main\nx=1", "2026-12-18", entry("日", "day"), entry("犬", "dog"));
	const oddRepo = setup({ download: async () => odd });
	await expect(run(oddRepo.deps)).rejects.toThrow("database_version");
	expect(oddRepo.written).toEqual([]);

	// The documentation does not match the manifest.
	const fresh = dictionary(
		"2026-352",
		"2026-12-18",
		entry("日", "day"),
		entry("犬", "dog"),
		entry("猫", "cat"),
	);
	const stale = setup({ download: async () => fresh });
	stale.files.set("docs/DATA_SOURCES.md", "nothing useful\n");
	await expect(run(stale.deps)).rejects.toThrow("doesn't match data/sources/manifest.json");
	expect(stale.written).toEqual([]);
});

test("a failing generator stops the update with an error", async () => {
	const fresh = dictionary(
		"2026-352",
		"2026-12-18",
		entry("日", "day"),
		entry("犬", "dog"),
		entry("猫", "cat"),
	);
	const repo = setup({ download: async () => fresh });
	repo.deps.generate = () => false;
	await expect(run(repo.deps)).rejects.toThrow("Regenerating the kanji data failed");
	expect(repo.outputs).toEqual([]);
});
