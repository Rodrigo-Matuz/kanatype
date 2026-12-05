/**
 * Keeps the bundled KANJIDIC2 current, as the EDRDG licence requires of apps that use it
 * ("there must be a procedure for regular updating of the data from the most recent versions
 * available", https://www.edrdg.org/edrdg/licence.html section 4).
 *
 *   bun scripts/update-kanjidic.ts [summary.md]
 *
 * Downloads the latest kanjidic2.xml.gz. If it differs from the pinned snapshot, it checks it
 * (a valid KANJIDIC2 file that still has every level-listed kanji), replaces the snapshot,
 * updates data/sources/manifest.json and docs/DATA_SOURCES.md, regenerates the app data, adds a
 * RELEASE.md line when the app's kanji change, and writes a summary of what changed. The monthly workflow
 * (.github/workflows/update-data.yml) turns that into a pull request to review.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { buildCurriculum, parseJLPTLevels } from "../src/data/jlpt/import";

type Kanji = { kanji: string; meanings: string[]; onReadings: string[]; kunReadings: string[] };
type Glosses = Record<string, string[]>;

export const KANJIDIC_URL = "https://www.edrdg.org/kanjidic/kanjidic2.xml.gz";
const RELEASE_LINE = "- **Kanji data updated**";

/** The version and creation date from a KANJIDIC2 header. */
export function readHeader(xml: string): { databaseVersion: string; created: string } {
	if (!/<kanjidic2>/.test(xml)) throw new Error("Not a KANJIDIC2 file");
	const databaseVersion = /<database_version>([^<]+)<\/database_version>/.exec(xml)?.[1];
	const created = /<date_of_creation>([^<]+)<\/date_of_creation>/.exec(xml)?.[1];
	if (!databaseVersion || !created) throw new Error("KANJIDIC2 header is missing its version");
	return { databaseVersion, created };
}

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
	return text.replace(/^## Changed\n\n?/m, `## Changed\n\n${line}\n`);
}

const list = (kanji: string[]) =>
	kanji.length
		? `${kanji.length} (${kanji.slice(0, 40).join(" ")}${kanji.length > 40 ? " …" : ""})`
		: "none";

async function download(url: string): Promise<Uint8Array> {
	for (let attempt = 1; ; attempt++) {
		try {
			const response = await fetch(url);
			if (!response.ok) throw new Error(`HTTP ${response.status}`);
			return new Uint8Array(await response.arrayBuffer());
		} catch (error) {
			if (attempt === 3) throw error;
			await new Promise((resolve) => setTimeout(resolve, attempt * 5000));
		}
	}
}

function output(values: Record<string, string>) {
	const file = process.env.GITHUB_OUTPUT;
	for (const [key, value] of Object.entries(values)) {
		if (file) appendFileSync(file, `${key}=${value}\n`);
		console.log(`${key}=${value}`);
	}
}

if (import.meta.main) {
	const root = new URL("../", import.meta.url);
	const path = (relative: string) => new URL(relative, root);
	const read = (relative: string) => readFileSync(path(relative), "utf8");
	const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
	const manifest = JSON.parse(read("data/sources/manifest.json"));
	const pinned = manifest["kanjidic2.xml.gz"];

	const archive = await download(KANJIDIC_URL);
	const checksum = sha256(archive);
	if (checksum === pinned.sha256) {
		console.log(`KANJIDIC2 ${pinned.databaseVersion} is current`);
		output({ changed: "false" });
		process.exit(0);
	}

	const xml = gunzipSync(archive).toString("utf8");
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
	writeFileSync(path("data/sources/kanjidic2.xml.gz"), archive);
	manifest["kanjidic2.xml.gz"] = { ...pinned, sha256: checksum, ...header };
	writeFileSync(path("data/sources/manifest.json"), `${JSON.stringify(manifest, null, "\t")}\n`);
	const sources = read("docs/DATA_SOURCES.md");
	if (!sources.includes(pinned.sha256)) throw new Error("DATA_SOURCES.md lacks the old checksum");
	writeFileSync(
		path("docs/DATA_SOURCES.md"),
		sources
			.replace(pinned.sha256, checksum)
			.replace(
				`version \`${pinned.databaseVersion}\``,
				`version \`${header.databaseVersion}\``,
			),
	);

	const generated = spawnSync("bun", ["scripts/generate-jlpt.ts"], {
		cwd: root,
		stdio: "inherit",
	});
	if (generated.status !== 0) throw new Error("Regenerating the kanji data failed");
	const changes = summarize(before, {
		curriculum: JSON.parse(read("src/data/jlpt/curriculum.json")),
		portuguese: JSON.parse(read("src/data/jlpt/pt-meanings.json")),
	});
	// Users only notice changes to the kanji the app uses; a dictionary-only update isn't news.
	const visible =
		changes.meanings.length + changes.readings.length > 0 ||
		Object.values(changes.portuguese).some((kanji) => kanji.length);
	if (visible) {
		writeFileSync(
			path("RELEASE.md"),
			withReleaseLine(read("RELEASE.md"), header.databaseVersion),
		);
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
	const summaryPath = process.argv[2];
	if (summaryPath) writeFileSync(summaryPath, summary);
	console.log(summary);
	output({ changed: "true", version: header.databaseVersion });
}
