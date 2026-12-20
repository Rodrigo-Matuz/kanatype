// All supported Japanese script categories in the app
/**
 * A kind of Japanese character the app can practise. Hiragana and katakana items are kana
 * (`KanaItem`); `kanji` items are practised by meaning (`MeaningKanjiItem`).
 */
export type ScriptType = "hiragana" | "katakana" | "kanji";
/** A script made of kana: `ScriptType` without `kanji`. */
export type KanaScript = Exclude<ScriptType, "kanji">;

// Base fields shared by all learning items
interface BaseJapaneseItem {
	romaji: string; // Latin transcription / expected user answer (e.g. "a", "shi", "neko")
}

// Hiragana / Katakana item
/**
 * A single hiragana or katakana character to practise. `romaji` is the answer the learner types
 * or picks; the character itself is in `kana`.
 */
export interface KanaItem extends BaseJapaneseItem {
	type: "hiragana" | "katakana";
	kana: string; // Japanese kana character (e.g. "あ", "シ")
}

/**
 * A kanji practised by its meaning. These come from `src/data/jlpt/curriculum.json` (built from
 * KANJIDIC2) through `practice-pool.ts`. `jlptLevel` runs from 1 to 5, where 5 is the easiest.
 * Unlike the kana items it has no `romaji`, because the answer is one of its `meanings`.
 */
export interface MeaningKanjiItem {
	type: "kanji";
	question: "meaning";
	kanji: string;
	jlptLevel: import("@/lib/jlpt/filter").JLPTLevel;
	meanings: readonly string[];
	onReadings: readonly string[];
	kunReadings: readonly string[];
}

// A hiragana and its katakana counterpart, asked together ("あ ア" has one reading)
/**
 * A hiragana and the katakana for the same sound, asked together, so that one `romaji` answer
 * covers both. Built by `getPairs` in `src/data/pairs.ts`.
 */
export interface PairItem extends BaseJapaneseItem {
	type: "pair";
	hiragana: string;
	katakana: string;
}

// Any supported learning item in the application
/**
 * Any one thing the app can ask about: a kana, a hiragana/katakana pair or a kanji. Check `type`
 * to tell them apart.
 */
export type JapaneseItem = KanaItem | PairItem | MeaningKanjiItem;
