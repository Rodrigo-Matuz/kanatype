import confusables from "@/data/confusables.json";
import type { KanaScript } from "@/types";

const DAKUTEN = /[\u3099\u309A]/g;

/** The characters of `kana` with voicing marks removed, so が gives か. */
function baseGlyphs(kana: string): string[] {
	return [...kana.normalize("NFD").replace(DAKUTEN, "")];
}

const lookalikeGroups = Object.fromEntries(
	(["hiragana", "katakana"] as const).map((script) => {
		const map = new Map<string, Set<string>>();
		for (const group of confusables[script]) {
			for (const glyph of group) {
				const peers = map.get(glyph) ?? new Set<string>();
				for (const other of group) if (other !== glyph) peers.add(other);
				map.set(glyph, peers);
			}
		}
		return [script, map];
	}),
) as Record<KanaScript, Map<string, Set<string>>>;

/**
 * Whether two kana strings look alike: same length, and every differing character (ignoring
 * voicing marks) is a known look-alike (ぬ/め, シ/ツ, きゃ/ちゃ). Identical shapes that differ
 * only by voicing marks (か/が) are a sound relation, not a look-alike.
 */
export function kanaLookalike(a: string, b: string, script: KanaScript): boolean {
	const left = baseGlyphs(a);
	const right = baseGlyphs(b);
	if (left.length !== right.length) return false;
	let differs = false;
	for (let index = 0; index < left.length; index++) {
		if (left[index] === right[index]) continue;
		if (!lookalikeGroups[script].get(left[index])?.has(right[index])) return false;
		differs = true;
	}
	return differs;
}

/** The glyphs that look like `glyph` in `script`; an empty set when it has none. */
export function lookalikePeers(glyph: string, script: KanaScript): ReadonlySet<string> {
	return lookalikeGroups[script].get(glyph) ?? new Set();
}

type Syllable = { row: string; voiced: boolean; yoon: boolean; vowel: string };

const SPECIAL: Record<string, [string, string]> = {
	shi: ["s", "i"],
	chi: ["t", "i"],
	tsu: ["t", "u"],
	fu: ["h", "u"],
	ji: ["z", "i"],
	n: ["n", ""],
	sha: ["sy", "a"],
	shu: ["sy", "u"],
	sho: ["sy", "o"],
	cha: ["ty", "a"],
	chu: ["ty", "u"],
	cho: ["ty", "o"],
	ja: ["zy", "a"],
	ju: ["zy", "u"],
	jo: ["zy", "o"],
};
const VOICED: Record<string, string> = { g: "k", z: "s", d: "t", b: "h", p: "h" };

/** Parses a kana romanization into its consonant row, voicing, yōon and vowel. */
export function parseSyllable(romaji: string): Syllable | null {
	if (romaji.startsWith("small ")) return null;
	const special = SPECIAL[romaji];
	const match = special ? null : /^([^aiueo]*)([aiueo])$/.exec(romaji);
	const consonant = special?.[0] ?? match?.[1];
	const vowel = special?.[1] ?? match?.[2];
	if (consonant === undefined || vowel === undefined) return null;
	const yoon = consonant.length > 1 && consonant.endsWith("y");
	const head = yoon ? consonant.slice(0, -1) : consonant;
	return { row: VOICED[head] ?? head, voiced: head in VOICED, yoon, vowel };
}

/**
 * How alike two kana readings sound (0..1): voicing pairs (ka/ga) 0.8, yōon variants of the
 * same row (kyo/ki) and same consonant (ka/ki) 0.6, same vowel only (ka/sa) 0.4.
 */
export function soundSimilarity(a: string, b: string): number {
	if (a === b) return 0;
	const x = parseSyllable(a);
	const y = parseSyllable(b);
	if (!x || !y) return 0;
	const sameRow = x.row === y.row;
	const sameVowel = x.vowel === y.vowel;
	if (sameRow && sameVowel && x.yoon === y.yoon && x.voiced !== y.voiced) return 0.8;
	if (sameRow && x.voiced === y.voiced) return 0.6;
	if (sameRow) return 0.3;
	if (sameVowel && x.yoon === y.yoon) return 0.4;
	return 0;
}
