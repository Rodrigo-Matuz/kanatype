import { expect, test } from "bun:test";
import curriculum from "@/data/jlpt/curriculum.json";
import {
	answerKeys,
	displayReading,
	isReadingAnswer,
	kanaToRomaji,
	readingKey,
	readingOptions,
	romajiToKana,
} from "./readings";

const kanji = (character: string) => {
	const found = curriculum.find((entry) => entry.kanji === character);
	if (!found) throw new Error(`no ${character}`);
	return found;
};
const accepts = (character: string, answer: string) => isReadingAnswer(answer, kanji(character));

test("romaji becomes hiragana the way an input method does", () => {
	expect(romajiToKana("nichi")).toEqual(["にち"]);
	expect(romajiToKana("shi")).toEqual(["し"]);
	expect(romajiToKana("si")).toEqual(["し"]);
	expect(romajiToKana("tsukue")).toEqual(["つくえ"]);
	expect(romajiToKana("kyou")).toEqual(["きょう"]);
	expect(romajiToKana("jyuu")).toEqual(["じゅう"]);
	expect(romajiToKana("gakkou")).toEqual(["がっこう"]);
	expect(romajiToKana("matchi")).toEqual(["まっち"]);
	expect(romajiToKana("hon")).toEqual(["ほん"]);
	expect(romajiToKana("kin'en")).toContain("きんえん");
	expect(romajiToKana("ONIGIRI")).toEqual(["おにぎり"]);
	expect(romajiToKana("kyō")).toEqual(["きょお"]);
});

test("nn is ん, and before a vowel it may also be ん then n", () => {
	expect(romajiToKana("kannji")).toEqual(["かんじ"]);
	expect(romajiToKana("kinnen")).toContain("きんねん");
	expect(romajiToKana("kinnen")).toContain("きんえん");
});

test("what is not romaji gives nothing", () => {
	expect(romajiToKana("")).toEqual([]);
	expect(romajiToKana("日")).toEqual([]);
	expect(romajiToKana("qx")).toEqual([]);
	expect(romajiToKana("two words 2")).toEqual([]);
});

test("long vowels are one sound however they are written", () => {
	const keys = ["きょう", "きょお", "きょー", "キョウ"].map(readingKey);
	expect(new Set(keys).size).toBe(1);
	expect(readingKey("けい")).toBe(readingKey("ええ".replace("ええ", "けえ")));
	expect(readingKey("おおきい")).toBe(readingKey("おうきい"));
});

test("katakana, dictionary marks and ぢ づ を fold to one form", () => {
	expect(readingKey("ニチ")).toBe("にち");
	expect(readingKey("ひと.つ")).toBe("ひとつ");
	expect(readingKey("-び")).toBe("び");
	expect(readingKey("つづく")).toBe(readingKey("つずく"));
	expect(answerKeys("ニチ")).toEqual(["にち"]);
	expect(answerKeys("nichi")).toEqual(["にち"]);
	expect(answerKeys("  ")).toEqual([]);
	expect(answerKeys("day")).not.toContain("にち");
});

test("日: on readings in any script, kun readings whole or as the stem", () => {
	for (const answer of ["nichi", "にち", "ニチ", "jitsu", "ジツ", "hi", "ひ", "ヒ", "bi", "ka"]) {
		expect(accepts("日", answer)).toBe(true);
	}
	for (const answer of ["ni", "chi", "hii", "nichii", "ひい", "sun"]) {
		expect(accepts("日", answer)).toBe(false);
	}
});

test("a kun reading with okurigana is accepted with or without it", () => {
	expect(accepts("見", "mi")).toBe(true);
	expect(accepts("見", "miru")).toBe(true);
	expect(accepts("見", "みる")).toBe(true);
	expect(accepts("見", "ken")).toBe(true);
	expect(accepts("食", "taberu")).toBe(true);
	expect(accepts("食", "ta")).toBe(true);
	expect(accepts("食", "shoku")).toBe(true);
	expect(accepts("食", "kuu")).toBe(true);
	expect(accepts("行", "iku")).toBe(true);
	expect(accepts("行", "okonau")).toBe(true);
});

test("long on readings: kyou, kyō, きょう and キョウ", () => {
	for (const answer of ["kyou", "kyo-", "kyō", "きょう", "キョウ", "きょお"]) {
		// 京 is read キョウ and ケイ.
		expect(accepts("京", answer.replace("kyo-", "kyoo"))).toBe(true);
	}
	expect(accepts("京", "kei")).toBe(true);
	expect(accepts("京", "kyu")).toBe(false);
});

test("a prefix or suffix mark is not part of what is typed", () => {
	expect(accepts("一", "hito")).toBe(true);
	expect(accepts("一", "hitotsu")).toBe(true);
	expect(accepts("一", "ichi")).toBe(true);
});

test("meanings in English are not mistaken for readings", () => {
	expect(accepts("日", "sun")).toBe(false);
	expect(accepts("日", "day")).toBe(false);
	expect(accepts("日", "")).toBe(false);
});

test("every dictionary reading of every kanji is accepted as typed (hiragana or katakana)", () => {
	for (const entry of curriculum) {
		for (const reading of [...entry.onReadings, ...entry.kunReadings]) {
			const typed = reading.replace(/[.-]/g, "");
			if (typed === "") continue;
			expect(isReadingAnswer(typed, entry), `${entry.kanji} ${reading}`).toBe(true);
		}
	}
});

/** A plain Hepburn writer, independent of the parser, to try the parser on every real reading. */
const BASE: Record<string, string> = {
	あ: "a",
	い: "i",
	う: "u",
	え: "e",
	お: "o",
	か: "ka",
	き: "ki",
	く: "ku",
	け: "ke",
	こ: "ko",
	が: "ga",
	ぎ: "gi",
	ぐ: "gu",
	げ: "ge",
	ご: "go",
	さ: "sa",
	し: "shi",
	す: "su",
	せ: "se",
	そ: "so",
	ざ: "za",
	じ: "ji",
	ず: "zu",
	ぜ: "ze",
	ぞ: "zo",
	た: "ta",
	ち: "chi",
	つ: "tsu",
	て: "te",
	と: "to",
	だ: "da",
	ぢ: "ji",
	づ: "zu",
	で: "de",
	ど: "do",
	な: "na",
	に: "ni",
	ぬ: "nu",
	ね: "ne",
	の: "no",
	は: "ha",
	ひ: "hi",
	ふ: "fu",
	へ: "he",
	ほ: "ho",
	ば: "ba",
	び: "bi",
	ぶ: "bu",
	べ: "be",
	ぼ: "bo",
	ぱ: "pa",
	ぴ: "pi",
	ぷ: "pu",
	ぺ: "pe",
	ぽ: "po",
	ま: "ma",
	み: "mi",
	む: "mu",
	め: "me",
	も: "mo",
	や: "ya",
	ゆ: "yu",
	よ: "yo",
	ら: "ra",
	り: "ri",
	る: "ru",
	れ: "re",
	ろ: "ro",
	わ: "wa",
	を: "o",
	ん: "n",
};
const SMALL_Y: Record<string, string> = { ゃ: "a", ゅ: "u", ょ: "o" };

function hepburn(kana: string): string {
	let out = "";
	const chars = [...kana];
	for (let i = 0; i < chars.length; i++) {
		const char = chars[i];
		if (char === "っ") {
			const next = BASE[chars[i + 1]] ?? "";
			out += next.startsWith("ch") ? "t" : (next[0] ?? "");
			continue;
		}
		if (char === "ー") {
			out += out.slice(-1);
			continue;
		}
		const base = BASE[char];
		if (base === undefined) throw new Error(`no romaji for ${char}`);
		const small = SMALL_Y[chars[i + 1]];
		if (small) {
			const stem = base.endsWith("i") ? base.slice(0, -1) : base;
			const glide = stem.endsWith("sh") || stem.endsWith("ch") || stem === "j" ? "" : "y";
			out += stem + glide + small;
			i++;
		} else if (char === "ん" && /^[あいうえおやゆよ]/.test(chars[i + 1] ?? "")) {
			out += "n'";
		} else {
			out += base;
		}
	}
	return out;
}

test("every reading of every kanji is accepted in romaji, written the usual way", () => {
	const toHiragana = (text: string) =>
		text.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));
	const misses: string[] = [];
	for (const entry of curriculum) {
		for (const reading of [...entry.onReadings, ...entry.kunReadings]) {
			const kana = toHiragana(reading.replace(/[.-]/g, ""));
			// Bound forms that end in っ (ジッ, ガッ) have no usual romaji of their own.
			if (kana === "" || kana.endsWith("っ") || /[ぁぃぅぇぉゎ]/.test(kana)) continue;
			const romaji = hepburn(kana);
			if (!isReadingAnswer(romaji, entry)) misses.push(`${entry.kanji} ${reading} ${romaji}`);
		}
	}
	expect(misses).toEqual([]);
});

test("a script restricts what counts: hiragana only for hiragana, katakana for katakana, letters for romaji", () => {
	const day = kanji("日");
	expect(isReadingAnswer("にち", day, "hiragana")).toBe(true);
	expect(isReadingAnswer("ニチ", day, "hiragana")).toBe(false);
	expect(isReadingAnswer("nichi", day, "hiragana")).toBe(false);
	expect(isReadingAnswer("ニチ", day, "katakana")).toBe(true);
	expect(isReadingAnswer("にち", day, "katakana")).toBe(false);
	expect(isReadingAnswer("nichi", day, "romaji")).toBe(true);
	expect(isReadingAnswer("にち", day, "romaji")).toBe(false);
	expect(isReadingAnswer("ニチ", day)).toBe(true);
});

test("readings are shown without dictionary marks, in the script asked for", () => {
	expect(displayReading("ひと.つ", "hiragana")).toBe("ひとつ");
	expect(displayReading("ひと.つ", "katakana")).toBe("ヒトツ");
	expect(displayReading("ひと.つ", "romaji")).toBe("hitotsu");
	expect(displayReading("-び", "romaji")).toBe("bi");
	expect(readingOptions(kanji("日"), "romaji")).toEqual(["nichi", "jitsu", "hi", "bi", "ka"]);
});

test("kana become Hepburn romaji", () => {
	const cases: Record<string, string> = {
		しゅう: "shuu",
		じゅう: "juu",
		がっこう: "gakkou",
		まっち: "matchi",
		きんえん: "kin'en",
		ほん: "hon",
		はっぴょう: "happyou",
		おおきい: "ookii",
	};
	for (const [kana, romaji] of Object.entries(cases)) expect(kanaToRomaji(kana)).toBe(romaji);
});

test("what is shown for every reading is accepted back, in each script", () => {
	for (const entry of curriculum) {
		for (const script of ["romaji", "hiragana", "katakana"] as const) {
			for (const shown of readingOptions(entry, script)) {
				if (/[ぁぃぅぇぉゎ]/.test(shown)) continue;
				expect(
					isReadingAnswer(shown, entry, script),
					`${entry.kanji} ${script} ${shown}`,
				).toBe(true);
			}
		}
	}
});
