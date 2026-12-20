/**
 * Keeps the bundled KANJIDIC2 current, as the EDRDG licence requires of apps that use it
 * ("there must be a procedure for regular updating of the data from the most recent versions
 * available", https://www.edrdg.org/edrdg/licence.html section 4).
 *
 *   bun run update:kanjidic [summary.md]
 *
 * Downloads the latest kanjidic2.xml.gz. If it differs from the pinned snapshot, it checks it
 * (a valid KANJIDIC2 file that still has every level-listed kanji), replaces the snapshot,
 * updates data/sources/manifest.json and docs/DATA_SOURCES.md, regenerates the app data, adds a
 * RELEASE.md line when the app's kanji change, and writes a summary of what changed.
 *
 * The monthly workflow (.github/workflows/update-data.yml) runs it and opens a pull request, but
 * EDRDG's server refuses some GitHub runner addresses; then the workflow opens a reminder issue
 * and the update is run locally (see docs/DATA_SOURCES.md).
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { buildCurriculum, parseJLPTLevels } from "../src/data/jlpt/import";

type Kanji = { kanji: string; meanings: string[]; onReadings: string[]; kunReadings: string[] };
type Glosses = Record<string, string[]>;

/** Where the latest gzipped KANJIDIC2 file is downloaded from (the EDRDG server). */
export const KANJIDIC_URL = "https://www.edrdg.org/kanjidic/kanjidic2.xml.gz";
const RELEASE_LINE = "- **Kanji data updated**";

/** The real file is about 15.6 MB uncompressed; this leaves room to grow and stops a bomb. */
export const MAX_XML_BYTES = 64 * 1024 * 1024;

/** The XML inside the downloaded archive, refusing one that unpacks to more than `limit` bytes. */
export function unpack(archive: Uint8Array, limit = MAX_XML_BYTES): string {
	return gunzipSync(archive, { maxOutputLength: limit }).toString("utf8");
}

// The formats EDRDG uses (the pinned manifest has "2026-339" and "2026-12-05"). The version ends up in
// a git branch name, `$GITHUB_OUTPUT`, a pull request title and two documents, so nothing else may pass.
const VERSION = /^\d{4}-\d{3}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** The version and creation date from a KANJIDIC2 header. */
export function readHeader(xml: string): { databaseVersion: string; created: string } {
	if (!/<kanjidic2>/.test(xml)) throw new Error("Not a KANJIDIC2 file");
	const databaseVersion = /<database_version>([^<]+)<\/database_version>/.exec(xml)?.[1];
	const created = /<date_of_creation>([^<]+)<\/date_of_creation>/.exec(xml)?.[1];
	if (!databaseVersion || !created) throw new Error("KANJIDIC2 header is missing its version");
	if (!VERSION.test(databaseVersion)) {
		throw new Error(
			`KANJIDIC2 database_version is not YYYY-DDD: ${JSON.stringify(databaseVersion)}`,
		);
	}
	if (!DATE.test(created)) {
		throw new Error(`KANJIDIC2 date_of_creation is not YYYY-MM-DD: ${JSON.stringify(created)}`);
	}
	return { databaseVersion, created };
}

/** Whether two lists hold the same items in the same order; a missing list counts as empty. */
const same = (a: string[] = [], b: string[] = []) =>
	a.length === b.length && a.every((value, index) => value === b[index]);

/** How the app's data changed: kanji whose English meanings or readings differ, and Portuguese. */
export function summarize(
	before: { curriculum: Kanji[]; portuguese: Glosses },
	after: { curriculum: Kanji[]; portuguese: Glosses },
) {
	const old = new Map(before.curriculum.map((item) => [item.kanji, item]));
	const meanings: string[] = [];
	const readings: string[] = [];
	for (const item of after.curriculum) {
		const previous = old.get(item.kanji);
		if (!previous) continue;
		if (!same(previous.meanings, item.meanings)) meanings.push(item.kanji);
		if (
			!same(previous.onReadings, item.onReadings) ||
			!same(previous.kunReadings, item.kunReadings)
		)
			readings.push(item.kanji);
	}
	const added = Object.keys(after.portuguese).filter((kanji) => !before.portuguese[kanji]);
	const removed = Object.keys(before.portuguese).filter((kanji) => !after.portuguese[kanji]);
	const changed = Object.keys(after.portuguese).filter(
		(kanji) =>
			before.portuguese[kanji] && !same(before.portuguese[kanji], after.portuguese[kanji]),
	);
	return { meanings, readings, portuguese: { added, removed, changed } };
}

/** The RELEASE.md line, replacing an earlier unreleased one so updates don't pile up. */
export function withReleaseLine(notes: string, databaseVersion: string): string {
	const line = `${RELEASE_LINE} to the latest KANJIDIC2 dictionary (version ${databaseVersion}): its corrections and new Portuguese meanings.`;
	const text = notes.replace(/\r\n/g, "\n");
	const lines = text.split("\n");
	const existing = lines.findIndex((entry) => entry.startsWith(RELEASE_LINE));
	if (existing >= 0) {
		lines[existing] = line;
		return lines.join("\n");
	}
	if (!/^## Changed$/m.test(text)) throw new Error("RELEASE.md has no ## Changed section");
	// A function, so `$&` or `$1` in the line is inserted as text, not read as a replacement pattern.
	return text.replace(/^## Changed\n\n?/m, () => `## Changed\n\n${line}\n`);
}

/**
 * Formats kanji for the pull request text: the count and the first 40 kanji, with an ellipsis if
 * there are more, or `none` for an empty list.
 */
const list = (kanji: string[]) =>
	kanji.length
		? `${kanji.length} (${kanji.slice(0, 40).join(" ")}${kanji.length > 40 ? " …" : ""})`
		: "none";

/**
 * Fetches `url` as bytes, giving each try 60 seconds. It tries up to three times, waiting 5 then
 * 10 seconds between tries, and throws the last error (a non-2xx status shows as `HTTP
 * <status>`) if the third fails.
 */
async function download(url: string): Promise<Uint8Array> {
	for (let attempt = 1; ; attempt++) {
		try {
			const response = await fetch(url, { signal: AbortSignal.timeout(60_000) });
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			return new Uint8Array(await response.arrayBuffer());
		} catch (error) {
			if (attempt === 3) throw error;
			await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
		}
	}
}

/** Everything the update touches outside this file, so a test can stand in for it. */
export type Deps = {
	/** Fetches the archive; throws when the server cannot be reached. */
	download: (url: string) => Promise<Uint8Array>;
	/** A text file of the repository, by path relative to its root. */
	read: (relative: string) => string;
	write: (relative: string, data: string | Uint8Array) => void;
	/** Regenerates the app's kanji data from the snapshot (scripts/generate-jlpt.ts); false if it failed. */
	generate: () => boolean;
	/** Publishes step outputs (`$GITHUB_OUTPUT` and the log). */
	output: (values: Record<string, string>) => void;
	log: (message: string) => void;
	error: (message: string) => void;
	/** Inside GitHub Actions an unreachable server is reported, not failed (see the header comment). */
	inGitHubActions: boolean;
	/** Keeps the pull request text, if the caller wants it. */
	saveSummary?: (text: string) => void;
};

/** The whole update. Returns the process exit code; throws when the new file must not be used. */
export async function run(deps: Deps): Promise<number> {
	const { read, write, output } = deps;
	const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
	const manifest = JSON.parse(read("data/sources/manifest.json"));
	const pinned = manifest["kanjidic2.xml.gz"];

	let archive: Uint8Array;
	try {
		archive = await deps.download(KANJIDIC_URL);
	} catch (error) {
		// EDRDG's server refuses some GitHub runner addresses (seen December 2026), so the workflow
		// reports it and asks for a local run instead of failing.
		deps.error(`Couldn't download ${KANJIDIC_URL}: ${error}`);
		output({ changed: "false", unreachable: "true" });
		return deps.inGitHubActions ? 0 : 1;
	}
	const checksum = sha256(archive);
	if (checksum === pinned.sha256) {
		deps.log(`KANJIDIC2 ${pinned.databaseVersion} is current`);
		output({ changed: "false" });
		return 0;
	}

	const xml = unpack(archive);
	const header = readHeader(xml);
	const levels = parseJLPTLevels(read("data/sources/jlpt.tsv"));
	const found = new Set(buildCurriculum(xml, levels).map((item) => item.kanji));
	const missing = [...levels.keys()].filter((kanji) => !found.has(kanji));
	if (missing.length) {
		throw new Error(`The new KANJIDIC2 lacks level-listed kanji: ${missing.join(" ")}`);
	}

	const before = {
		curriculum: JSON.parse(read("src/data/jlpt/curriculum.json")) as Kanji[],
		portuguese: JSON.parse(read("src/data/jlpt/pt-meanings.json")) as Glosses,
	};
	// Check everything before writing anything, so a failure leaves the snapshot untouched.
	const sources = read("docs/DATA_SOURCES.md");
	const pinnedVersion = `version \`${pinned.databaseVersion}\``;
	if (!sources.includes(pinned.sha256) || !sources.includes(pinnedVersion)) {
		throw new Error("docs/DATA_SOURCES.md doesn't match data/sources/manifest.json");
	}
	write("data/sources/kanjidic2.xml.gz", archive);
	manifest["kanjidic2.xml.gz"] = { ...pinned, sha256: checksum, ...header };
	write("data/sources/manifest.json", `${JSON.stringify(manifest, null, "\t")}\n`);
	write(
		"docs/DATA_SOURCES.md",
		sources
			.replace(pinned.sha256, () => checksum)
			.replace(pinnedVersion, () => `version \`${header.databaseVersion}\``),
	);

	if (!deps.generate()) throw new Error("Regenerating the kanji data failed");
	const changes = summarize(before, {
		curriculum: JSON.parse(read("src/data/jlpt/curriculum.json")),
		portuguese: JSON.parse(read("src/data/jlpt/pt-meanings.json")),
	});
	// Users only notice changes to the kanji the app uses; a dictionary-only update isn't news.
	const visible =
		changes.meanings.length + changes.readings.length > 0 ||
		Object.values(changes.portuguese).some((kanji) => kanji.length);
	if (visible) {
		write("RELEASE.md", withReleaseLine(read("RELEASE.md"), header.databaseVersion));
	}
	const summary = `Monthly KANJIDIC2 update: version \`${pinned.databaseVersion}\` (${pinned.created}) → \`${header.databaseVersion}\` (${header.created}), from ${KANJIDIC_URL}.

Keeping the bundled dictionary current is a condition of the [EDRDG licence](https://www.edrdg.org/edrdg/licence.html) (section 4).

What changes for the ${found.size} curriculum kanji:
- English meanings: ${list(changes.meanings)}
- Readings: ${list(changes.readings)}
- Portuguese meanings added: ${list(changes.portuguese.added)}
- Portuguese meanings changed: ${list(changes.portuguese.changed)}
- Portuguese meanings removed: ${list(changes.portuguese.removed)}

${visible ? "RELEASE.md gets a line about it." : "None of the app's kanji change, so only the bundled dictionary file and its checksum are updated (no RELEASE.md line)."}

The new file was checked (a KANJIDIC2 file that still has every level-listed kanji), and the checks and tests passed in the workflow. Review the diffs of \`src/data/jlpt/*.json\`, then merge; it ships with the next release.
`;
	deps.saveSummary?.(summary);
	deps.log(summary);
	output({ changed: "true", version: header.databaseVersion });
	return 0;
}

if (import.meta.main) {
	const root = new URL("../", import.meta.url);
	const path = (relative: string) => new URL(relative, root);
	process.exitCode = await run({
		download,
		read: (relative) => readFileSync(path(relative), "utf8"),
		write: (relative, data) => writeFileSync(path(relative), data),
		generate: () =>
			spawnSync("bun", ["scripts/generate-jlpt.ts"], { cwd: root, stdio: "inherit" })
				.status === 0,
		output(values) {
			const file = process.env.GITHUB_OUTPUT;
			for (const [key, value] of Object.entries(values)) {
				if (file) appendFileSync(file, `${key}=${value}\n`);
				console.log(`${key}=${value}`);
			}
		},
		log: (message) => console.log(message),
		error: (message) => console.error(message),
		inGitHubActions: Boolean(process.env.GITHUB_ACTIONS),
		saveSummary: process.argv[2] ? (text) => writeFileSync(process.argv[2], text) : undefined,
	});
}
