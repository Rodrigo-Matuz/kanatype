import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { gunzipSync } from "node:zlib";
import {
	buildCurriculum,
	buildPortugueseMeanings,
	buildSimilarKanji,
	parseJLPTLevels,
} from "../src/data/jlpt/import";

const source = new URL("../data/sources/", import.meta.url);
const archive = await readFile(new URL("kanjidic2.xml.gz", source));
const levels = await readFile(new URL("jlpt.tsv", source));
const lookalikes = await readFile(new URL("similar-kanji.txt", source));
const manifest = JSON.parse(await readFile(new URL("manifest.json", source), "utf8"));
/** The SHA-256 of `contents` as lower-case hex, to compare with `data/sources/manifest.json`. */
const sha256 = (contents: Uint8Array) => createHash("sha256").update(contents).digest("hex");
for (const [name, contents] of [
	["kanjidic2.xml.gz", archive],
	["jlpt.tsv", levels],
	["similar-kanji.txt", lookalikes],
] as const) {
	if (sha256(contents) !== manifest[name].sha256) {
		throw new Error(`${name} doesn't match data/sources/manifest.json; verify its provenance`);
	}
}
const xml = gunzipSync(archive).toString("utf8");
const jlptLevels = parseJLPTLevels(levels.toString("utf8"));
const curriculum = buildCurriculum(xml, jlptLevels);
// Every level-listed kanji must be in the dictionary (a dropped entry would silently shrink a level).
if (curriculum.length !== jlptLevels.size)
	throw new Error(`Expected ${jlptLevels.size} kanji; received ${curriculum.length}`);
const portuguese = buildPortugueseMeanings(xml, jlptLevels);
// The Portuguese glosses grow over time; a sharp drop means the XML format changed.
if (Object.keys(portuguese).length < curriculum.length * 0.8)
	throw new Error(
		`Only ${Object.keys(portuguese).length} of ${curriculum.length} kanji have Portuguese glosses`,
	);
const similar = buildSimilarKanji(
	lookalikes.toString("utf8"),
	curriculum.map((item) => item.kanji),
);
const output = new URL("../src/data/jlpt/curriculum.json", import.meta.url);
const similarOutput = new URL("../src/data/jlpt/similar.json", import.meta.url);
const ptOutput = new URL("../src/data/jlpt/pt-meanings.json", import.meta.url);
await writeFile(output, `${JSON.stringify(curriculum, null, "	")}\n`);
await writeFile(ptOutput, `${JSON.stringify(portuguese, null, "	")}\n`);
await writeFile(similarOutput, `${JSON.stringify(similar, null, "	")}\n`);
const formatted = spawnSync(
	"bunx",
	[
		"@biomejs/biome",
		"format",
		"--write",
		fileURLToPath(output),
		fileURLToPath(ptOutput),
		fileURLToPath(similarOutput),
	],
	{
		stdio: "inherit",
	},
);
if (formatted.status !== 0) throw new Error("Failed to format generated curriculum");
console.log(
	`Generated ${curriculum.length} JLPT-aligned kanji entries from verified offline sources`,
);
