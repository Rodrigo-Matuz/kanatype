/** Kana, kanji and the Japanese punctuation and full-width forms. */
const JAPANESE = /[\u3000-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uff00-\uffef]/;

/**
 * The `lang` for text the learner or a file supplied: "ja" when it holds Japanese, so it is drawn
 * with Japanese glyph forms and read aloud in a Japanese voice; otherwise left to the page.
 */
export function japaneseLang(text: string): "ja" | undefined {
	return JAPANESE.test(text) ? "ja" : undefined;
}
