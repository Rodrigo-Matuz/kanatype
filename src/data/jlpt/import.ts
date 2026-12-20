import { XMLParser } from "fast-xml-parser";
import type { JLPTLevel } from "../../lib/jlpt/filter";

/**
 * One kanji of the curriculum, in the shape `buildCurriculum` returns and
 * `scripts/generate-jlpt.ts` writes to `curriculum.json`: its JLPT level and its English
 * meanings and readings from KANJIDIC2. A reading list is empty when the kanji has none of that
 * kind.
 */
export interface CurriculumKanji {
	kanji: string;
	jlptLevel: JLPTLevel;
	meanings: string[];
	onReadings: string[];
	kunReadings: string[];
}

type Reading = { "#text": string; "@_r_type": string };
type Meaning = string | { "#text": string; "@_m_lang": string };
type Character = {
	literal: string;
	reading_meaning?: { rmgroup: { reading?: Reading[]; meaning?: Meaning[] }[] };
};

/** Parses a KANJIDIC2 XML file into its character entries, by literal. */
function parseCharacters(xml: string): Map<string, Character> {
	const parser = new XMLParser({
		ignoreAttributes: false,
		parseTagValue: false,
		isArray: (tag: string) => ["character", "rmgroup", "reading", "meaning"].includes(tag),
	});
	const document = parser.parse(xml) as { kanjidic2?: { character?: Character[] } };
	return new Map((document.kanjidic2?.character ?? []).map((entry) => [entry.literal, entry]));
}

/**
 * The Portuguese meanings of each kanji in `levels`, by kanji. A kanji with none is left out; one
 * missing from the dictionary throws.
 */
export function buildPortugueseMeanings(
	xml: string,
	levels: Map<string, JLPTLevel>,
): Record<string, string[]> {
	const characters = parseCharacters(xml);
	const result: Record<string, string[]> = {};
	for (const kanji of levels.keys()) {
		const character = characters.get(kanji);
		if (!character) throw new Error(`Missing dictionary entry for ${kanji}`);
		const meanings = (character.reading_meaning?.rmgroup ?? []).flatMap((group) =>
			(group.meaning ?? []).flatMap((meaning) =>
				typeof meaning !== "string" && meaning["@_m_lang"] === "pt"
					? [meaning["#text"]]
					: [],
			),
		);
		if (meanings.length) result[kanji] = meanings;
	}
	return result;
}

/**
 * The curriculum entry for each kanji in `levels` (in that order): English meanings and on/kun
 * readings from KANJIDIC2. Throws for a kanji missing from the dictionary or without an English
 * meaning.
 */
export function buildCurriculum(xml: string, levels: Map<string, JLPTLevel>): CurriculumKanji[] {
	const characters = parseCharacters(xml);
	return [...levels].map(([kanji, jlptLevel]) => {
		const character = characters.get(kanji);
		if (!character) throw new Error(`Missing dictionary entry for ${kanji}`);
		const groups = character.reading_meaning?.rmgroup ?? [];
		const meanings = groups.flatMap((group) =>
			(group.meaning ?? []).filter(
				(meaning): meaning is string => typeof meaning === "string",
			),
		);
		if (!meanings.length) throw new Error(`Missing English meaning for ${kanji}`);
		const readings = groups.flatMap((group) => group.reading ?? []);
		return {
			kanji,
			jlptLevel,
			meanings,
			onReadings: readings
				.filter((reading) => reading["@_r_type"] === "ja_on")
				.map((reading) => reading["#text"]),
			kunReadings: readings
				.filter((reading) => reading["@_r_type"] === "ja_kun")
				.map((reading) => reading["#text"]),
		};
	});
}

/**
 * Parses the JLPT list, one `level<TAB>kanji…` row per line, into a level for each kanji. Throws
 * on a malformed row (level not 1-5, empty or extra columns) or a kanji listed twice.
 */
export function parseJLPTLevels(tsv: string): Map<string, JLPTLevel> {
	const levels = new Map<string, JLPTLevel>();
	for (const line of tsv.trim().split(/\r?\n/)) {
		const [rawLevel, characters, ...extra] = line.split("\t");
		if (!/^[1-5]$/.test(rawLevel) || !characters || extra.length) {
			throw new Error(`Invalid JLPT row: ${line}`);
		}
		const level = Number(rawLevel) as JLPTLevel;
		for (const kanji of Array.from(characters)) {
			if (levels.has(kanji)) throw new Error(`Duplicate JLPT kanji: ${kanji}`);
			levels.set(kanji, level);
		}
	}
	return levels;
}

/**
 * Look-alike kanji from siikamiika/similar-kanji (MIT): each line is `kanji/similar/similar/…/`.
 * Kept only between curriculum kanji, made symmetric (if 未 lists 末, 末 also gets 未), in
 * source order, keyed in curriculum order so the generated file is stable.
 */
export function buildSimilarKanji(
	text: string,
	glyphs: readonly string[],
): Record<string, string[]> {
	const known = new Set(glyphs);
	const similar = new Map<string, string[]>();
	const link = (from: string, to: string) => {
		const list = similar.get(from) ?? [];
		if (!list.includes(to)) list.push(to);
		similar.set(from, list);
	};
	for (const line of text.split(/\r?\n/)) {
		const [head, ...rest] = line.split("/").filter(Boolean);
		if (!head || !known.has(head)) continue;
		for (const other of rest) {
			if (other === head || !known.has(other)) continue;
			link(head, other);
			link(other, head);
		}
	}
	const result: Record<string, string[]> = {};
	for (const glyph of glyphs) {
		const list = similar.get(glyph);
		if (list?.length) result[glyph] = list;
	}
	return result;
}
