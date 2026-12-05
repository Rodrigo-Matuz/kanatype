import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import curriculum from "../src/data/jlpt/curriculum.json";
import {
	buildPortugueseMeanings,
	buildSimilarKanji,
	parseJLPTLevels,
} from "../src/data/jlpt/import";
import ptMeanings from "../src/data/jlpt/pt-meanings.json";
import similar from "../src/data/jlpt/similar.json";

const source = new URL("../data/sources/", import.meta.url);
const archive = readFileSync(new URL("kanjidic2.xml.gz", source));
const tsv = readFileSync(new URL("jlpt.tsv", source));
const sha256 = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const manifest = JSON.parse(readFileSync(new URL("manifest.json", source), "utf8"));

test("Portuguese extraction uses the verified bundled EDRDG and KanjiAPI snapshots", () => {
	expect(sha256(archive)).toBe(manifest["kanjidic2.xml.gz"].sha256);
	expect(sha256(tsv)).toBe(manifest["jlpt.tsv"].sha256);
	const glosses = buildPortugueseMeanings(
		gunzipSync(archive).toString("utf8"),
		parseJLPTLevels(tsv.toString("utf8")),
	);
	// N5–N2 are fully translated; N1 is mostly translated (counts move with dictionary updates).
	for (const level of [5, 4, 3, 2]) {
		const kanji = curriculum.filter((item) => item.jlptLevel === level);
		expect(kanji.every((item) => glosses[item.kanji]?.length)).toBe(true);
	}
	expect(Object.keys(glosses).length).toBeGreaterThan(curriculum.length * 0.8);
	expect(glosses.日).toContain("dia");
	expect(glosses.人).toContain("pessoa");
});

test("checked-in Portuguese artifact matches pinned extraction without rewriting files", () => {
	const regenerated = buildPortugueseMeanings(
		gunzipSync(archive).toString("utf8"),
		parseJLPTLevels(tsv.toString("utf8")),
	);
	expect(regenerated).toEqual(ptMeanings);
});

test("look-alike kanji come from the pinned similar-kanji snapshot, symmetric and in-curriculum", () => {
	const text = readFileSync(new URL("similar-kanji.txt", source));
	expect(sha256(text)).toBe(manifest["similar-kanji.txt"].sha256);
	const glyphs = curriculum.map((item) => item.kanji);
	expect(buildSimilarKanji(text.toString("utf8"), glyphs)).toEqual(similar);
	const known = new Set(glyphs);
	const table = similar as Record<string, string[]>;
	for (const [kanji, peers] of Object.entries(table)) {
		expect(known.has(kanji)).toBe(true);
		for (const peer of peers) {
			expect(known.has(peer)).toBe(true);
			expect(table[peer]).toContain(kanji);
		}
	}
	expect(table.未).toContain("末");
	expect(Object.keys(table)).toHaveLength(2136);
	expect(readFileSync(new URL("similar-kanji.LICENSE", source), "utf8")).toContain(
		"Copyright (c) 2017 siikamiika",
	);
});

test("docs/DATA_SOURCES.md lists the pinned checksums and KANJIDIC2 version", () => {
	const doc = readFileSync(new URL("../docs/DATA_SOURCES.md", import.meta.url), "utf8");
	for (const name of ["kanjidic2.xml.gz", "jlpt.tsv", "similar-kanji.txt"]) {
		expect(doc).toContain(manifest[name].sha256);
	}
	expect(doc).toContain(`version \`${manifest["kanjidic2.xml.gz"].databaseVersion}\``);
});
