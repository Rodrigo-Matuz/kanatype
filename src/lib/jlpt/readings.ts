/**
 * Answering a kanji with how it is read. A reading is accepted typed in hiragana, in katakana or
 * in romaji, whichever the learner prefers, and the learner never has to type a meaning in their
 * own language. Everything is compared as hiragana, after a small clean-up:
 *
 * - Romaji is turned into hiragana the way an input method would (shi or si, tsu or tu, a doubled
 *   consonant for っ, n before a consonant or at the end for ん, nn or n' too).
 * - Katakana becomes hiragana.
 * - Dictionary marks are dropped: for a kun reading such as ひと.つ both the whole reading (ひとつ)
 *   and the part before the dot (ひと) count, and ひと- or -び count as ひと and び.
 * - Long vowels are equal however they are written: おう, おお, おー and ō are one sound, and so
 *   are えい, ええ and ē. Different words that differ only there are never both readings of one
 *   kanji in a way that matters for a single question.
 * - ぢ and づ count as じ and ず, and を as お.
 */

const VOWELS = "aiueo";
const VOWEL_KANA: Record<string, string> = { a: "あ", i: "い", u: "う", e: "え", o: "お" };

/** Romaji for each kana, longest spellings first when parsing. Several spellings may share a kana. */
const SYLLABLES: Record<string, string> = (() => {
	const table: Record<string, string> = {};
	const rows: Record<string, string[]> = {
		"": ["あ", "い", "う", "え", "お"],
		k: ["か", "き", "く", "け", "こ"],
		g: ["が", "ぎ", "ぐ", "げ", "ご"],
		s: ["さ", "し", "す", "せ", "そ"],
		z: ["ざ", "じ", "ず", "ぜ", "ぞ"],
		t: ["た", "ち", "つ", "て", "と"],
		d: ["だ", "ぢ", "づ", "で", "ど"],
		n: ["な", "に", "ぬ", "ね", "の"],
		h: ["は", "ひ", "ふ", "へ", "ほ"],
		b: ["ば", "び", "ぶ", "べ", "ぼ"],
		p: ["ぱ", "ぴ", "ぷ", "ぺ", "ぽ"],
		m: ["ま", "み", "む", "め", "も"],
		r: ["ら", "り", "る", "れ", "ろ"],
	};
	for (const [consonant, kana] of Object.entries(rows)) {
		[...VOWELS].forEach((vowel, index) => {
			table[consonant + vowel] = kana[index];
		});
	}
	Object.assign(table, {
		ya: "や",
		yu: "ゆ",
		yo: "よ",
		wa: "わ",
		wo: "を",
		shi: "し",
		chi: "ち",
		tsu: "つ",
		fu: "ふ",
		ji: "じ",
	});
	// Contracted syllables: a consonant, then ya, yu or yo (kya, sha, cha, ja ...).
	const small = { a: "ゃ", u: "ゅ", o: "ょ" } as const;
	const contracted: Array<[string[], string]> = [
		[["ky"], "き"],
		[["gy"], "ぎ"],
		[["sh", "sy"], "し"],
		[["j", "zy", "jy"], "じ"],
		[["ch", "ty", "cy"], "ち"],
		[["dy"], "ぢ"],
		[["ny"], "に"],
		[["hy"], "ひ"],
		[["by"], "び"],
		[["py"], "ぴ"],
		[["my"], "み"],
		[["ry"], "り"],
	];
	for (const [spellings, base] of contracted) {
		for (const spelling of spellings) {
			for (const [vowel, mark] of Object.entries(small))
				table[spelling + vowel] = base + mark;
		}
	}
	// A few alternative spellings an input method accepts.
	Object.assign(table, { si: "し", ti: "ち", tu: "つ", hu: "ふ", zi: "じ", di: "ぢ", du: "づ" });
	return table;
})();

const MAX_SYLLABLE = 3;
/** The most spellings ever kept for one answer (the ambiguous "nn" can branch). */
const MAX_CANDIDATES = 8;

const MACRONS: Record<string, string> = { ā: "aa", ī: "ii", ū: "uu", ē: "ee", ō: "oo" };

/** The hiragana an ASCII answer could stand for; empty when it is not romaji. */
export function romajiToKana(input: string): string[] {
	const text = [...input.normalize("NFKC").toLowerCase()]
		.map((char) => MACRONS[char] ?? char)
		.join("")
		// An apostrophe after n marks ん (kin'en); spelled out as nn it parses the same way.
		.replace(/n['’`]/g, "nn")
		.replace(/[\s'’`\-.·]/g, "");
	if (text === "" || !/^[a-z]+$/.test(text)) return [];
	const results = new Set<string>();
	const walk = (at: number, built: string) => {
		if (results.size >= MAX_CANDIDATES) return;
		if (at === text.length) {
			results.add(built);
			return;
		}
		const char = text[at];
		const next = text[at + 1];
		// ん: "nn", or n before a consonant (not y) or at the end.
		if (char === "n") {
			if (next === "n") {
				walk(at + 2, `${built}ん`);
				// "kinnen" can also be きんねん: the first n is ん, the second starts ね.
				const after = text[at + 2];
				if (after && VOWELS.includes(after)) walk(at + 1, `${built}ん`);
				return;
			}
			if (next === undefined || (!VOWELS.includes(next) && next !== "y")) {
				walk(at + 1, `${built}ん`);
				return;
			}
		}
		// っ: a doubled consonant (not n), or the "t" of tch.
		if (next === char && !VOWELS.includes(char) && char !== "n") {
			walk(at + 1, `${built}っ`);
			return;
		}
		if (char === "t" && next === "c" && text[at + 2] === "h") {
			walk(at + 1, `${built}っ`);
			return;
		}
		for (let length = MAX_SYLLABLE; length >= 1; length--) {
			const part = text.slice(at, at + length);
			const kana = part.length === length ? SYLLABLES[part] : undefined;
			if (kana) {
				walk(at + length, built + kana);
				return;
			}
		}
	};
	walk(0, "");
	return [...results];
}

const KATAKANA = /[\u30a1-\u30f6]/g;
const ROW_VOWEL: Array<[string, string]> = [
	["あかがさざただなはばぱまやらわ", "a"],
	["いきぎしじちぢにひびぴみり", "i"],
	["うくぐすずつづぬふぶぷむゆる", "u"],
	["えけげせぜてでねへべぺめれ", "e"],
	["おこごそぞとどのほぼぽもよろをょ", "o"],
];

/** The vowel a kana ends on, for stretching a long-vowel mark; "" when it has none (ん, っ). */
function vowelOf(kana: string): string {
	if (kana === "ゃ") return "a";
	if (kana === "ゅ") return "u";
	for (const [kanas, vowel] of ROW_VOWEL) if (kanas.includes(kana)) return vowel;
	return "";
}

/** Whether the text is made of kana (and the marks that go with them) and nothing else. */
const KANA_ONLY = /^[\u3041-\u3096\u30a1-\u30fa\u30fcー・.\-\s]+$/;

/**
 * The comparable form of a reading written in kana: hiragana, no marks, long vowels equal.
 * Returns "" when there is nothing left.
 */
export function readingKey(reading: string): string {
	const kana = reading
		.normalize("NFKC")
		.replace(KATAKANA, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60))
		.replace(/[\s.\-・]/g, "")
		.replace(/[ぢ]/g, "じ")
		.replace(/[づ]/g, "ず")
		.replace(/を/g, "お");
	let key = "";
	for (const char of kana) {
		const vowel = vowelOf(key.slice(-1));
		if (char === "ー") {
			if (vowel) key += VOWEL_KANA[vowel];
			continue;
		}
		// おう / えい after an o / e sound are written the same as おお / ええ.
		if (char === "う" && vowel === "o") key += "お";
		else if (char === "い" && vowel === "e") key += "え";
		else key += char;
	}
	return key;
}

/** The forms in which a dictionary reading may be typed. */
function readingForms(reading: string): string[] {
	const cleaned = reading.normalize("NFKC").trim();
	const dot = cleaned.indexOf(".");
	const stem = dot === -1 ? cleaned : cleaned.slice(0, dot);
	const whole = cleaned.replace(".", "");
	return [...new Set([readingKey(whole), readingKey(stem)].filter((key) => key !== ""))];
}

/** In which script a reading is written or asked for. */
export type ReadingScript = "romaji" | "hiragana" | "katakana";

/** What a kanji question asks for: its meaning in the app's language, or how it is read. */
export type KanjiAnswer = "meaning" | ReadingScript;
/**
 * Every `KanjiAnswer`, in the order the kanji answer menu lists them. Also used to check a stored
 * answer setting.
 */
export const KANJI_ANSWERS: readonly KanjiAnswer[] = ["meaning", "romaji", "hiragana", "katakana"];

const HAS_HIRAGANA = /[\u3041-\u3096]/;
const HAS_KATAKANA = /[\u30a1-\u30fa]/;

/**
 * All the keys an answer could mean as a reading; empty when it is neither kana nor romaji.
 * With a `script`, only an answer written in that script counts: hiragana for hiragana, katakana
 * for katakana, letters for romaji.
 */
export function answerKeys(answer: string, script?: ReadingScript): string[] {
	const trimmed = answer.trim();
	if (trimmed === "") return [];
	if (KANA_ONLY.test(trimmed)) {
		if (script === "romaji") return [];
		if (script === "hiragana" && HAS_KATAKANA.test(trimmed)) return [];
		if (script === "katakana" && HAS_HIRAGANA.test(trimmed)) return [];
		const key = readingKey(trimmed);
		return key === "" ? [] : [key];
	}
	if (script === "hiragana" || script === "katakana") return [];
	return [
		...new Set(
			romajiToKana(trimmed)
				.map(readingKey)
				.filter((key) => key !== ""),
		),
	];
}

/**
 * Whether the answer is one of the kanji's readings, typed as hiragana, katakana or romaji (or,
 * with a `script`, only in that one).
 */
export function isReadingAnswer(
	answer: string,
	readings: { onReadings: readonly string[]; kunReadings: readonly string[] },
	script?: ReadingScript,
): boolean {
	const keys = answerKeys(answer, script);
	if (keys.length === 0) return false;
	const accepted = new Set(
		[...readings.onReadings, ...readings.kunReadings].flatMap(readingForms),
	);
	return keys.some((key) => accepted.has(key));
}

/** The readings as the hint shows them: on readings, then kun readings, as the dictionary has them. */
export function readingsText(readings: {
	onReadings: readonly string[];
	kunReadings: readonly string[];
}): string {
	return [...readings.onReadings, ...readings.kunReadings].join(", ");
}

// ---- Showing a reading in a chosen script (for the options of a multiple-choice question) ----

/** Katakana ァ to ヶ in the text as the matching hiragana; other characters are unchanged. */
const toHiragana = (text: string) =>
	text.replace(KATAKANA, (char) => String.fromCharCode(char.charCodeAt(0) - 0x60));
/** Hiragana ぁ to ゖ in the text as the matching katakana; other characters are unchanged. */
const toKatakana = (text: string) =>
	text.replace(/[\u3041-\u3096]/g, (char) => String.fromCharCode(char.charCodeAt(0) + 0x60));

/** The spellings an input method also accepts but that are not the usual Hepburn ones. */
const ALTERNATIVE = /^(si|ti|tu|hu|zi|di|du|[a-z]*(sy|ty|cy|zy|jy|dy))/;

const ROMAJI_OF: Record<string, string> = (() => {
	const table: Record<string, string> = {};
	for (const [romaji, kana] of Object.entries(SYLLABLES)) {
		if (ALTERNATIVE.test(romaji)) continue;
		if (!(kana in table) || romaji.length < table[kana].length) table[kana] = romaji;
	}
	// ぢ and づ read as じ and ず; を as o.
	Object.assign(table, { ぢ: "ji", づ: "zu", を: "o", ぢゃ: "ja", ぢゅ: "ju", ぢょ: "jo" });
	return table;
})();

const SMALL_YOU = "ゃゅょ";

/** Hepburn romaji for hiragana (a long-vowel mark repeats the vowel); anything else is kept. */
export function kanaToRomaji(hiragana: string): string {
	const chars = [...hiragana];
	let out = "";
	for (let index = 0; index < chars.length; index++) {
		const char = chars[index];
		const small = chars[index + 1];
		const pair = small && SMALL_YOU.includes(small) ? char + small : "";
		if (pair && ROMAJI_OF[pair]) {
			out += ROMAJI_OF[pair];
			index++;
		} else if (char === "っ") {
			const next = kanaToRomaji(chars.slice(index + 1, index + 3).join(""));
			out += next.startsWith("ch") ? "t" : next.slice(0, 1);
		} else if (char === "ー") {
			out += out.slice(-1);
		} else if (char === "ん") {
			out += /^[あいうえおやゆよ]/.test(chars[index + 1] ?? "") ? "n'" : "n";
		} else {
			out += ROMAJI_OF[char] ?? char;
		}
	}
	return out;
}

/** A dictionary reading as it is shown: no marks, in the chosen script. */
export function displayReading(reading: string, script: ReadingScript): string {
	const hiragana = toHiragana(reading.normalize("NFKC").replace(/[\s.\-・]/g, ""));
	if (script === "hiragana") return hiragana;
	if (script === "katakana") return toKatakana(hiragana);
	return kanaToRomaji(hiragana);
}

/** Every reading of a kanji as it would be shown in `script`, without repeats. */
export function readingOptions(
	readings: { onReadings: readonly string[]; kunReadings: readonly string[] },
	script: ReadingScript,
): string[] {
	return [
		...new Set(
			[...readings.onReadings, ...readings.kunReadings]
				// Bound forms that end in っ (ジッ, ガッ) are not words of their own, so not offered.
				.filter((reading) => !/[っッ]$/.test(reading.replace(/[.-]/g, "")))
				.map((reading) => displayReading(reading, script))
				.filter((text) => text !== ""),
		),
	];
}

/** The romaji of text shown in any script, for comparing sounds. */
export function readingToRomaji(text: string): string {
	return kanaToRomaji(toHiragana(text));
}
