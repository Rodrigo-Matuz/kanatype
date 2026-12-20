import type { TextLibrary } from "./library";

/** Which example text: the script it is written in, `mixed` meaning kanji with kana. */
export type ExampleTextId = "hiragana" | "katakana" | "mixed";

/** One built-in example text to try typing: its id and its Japanese content. */
export type ExampleText = { id: ExampleTextId; content: string };

/**
 * Three short texts to try typing, written for the app: one in hiragana only, one in katakana
 * only (loanwords, so a menu and lists), and one that mixes kanji with kana, as real Japanese
 * does. Plain, everyday words; each has more than one paragraph so the passage buttons work.
 */
export const EXAMPLE_TEXTS: readonly ExampleText[] = [
	{
		id: "hiragana",
		content: `あさ、わたしはろくじにおきます。
まどをあけると、そらはあおくて、とりがないています。
かおをあらって、はをみがいて、あさごはんをたべます。
ごはんとみそしると、たまごをたべて、おちゃをのみます。

きょうはがっこうがやすみです。
ともだちとこうえんにいって、いっしょにさんぽをします。
こうえんにはおおきなきがあって、はながたくさんさいています。
ねこがいすのうえでねています。わたしはそっとあるいて、ねこのそばにすわります。`,
	},
	{
		id: "katakana",
		content: `カフェ・メニュー
コーヒー、カフェラテ、ココア、ミルクティー、オレンジジュース、
サンドイッチ、ハンバーガー、スパゲッティ、サラダ、ピザ、
チーズケーキ、アイスクリーム、チョコレート、ケーキ

スポーツ
テニス、サッカー、バスケットボール、ゴルフ、スキー、ヨガ、マラソン

ガジェット
テレビ、ラジオ、カメラ、パソコン、スマートフォン、キーボード、マウス、プリンター`,
	},
	{
		id: "mixed",
		content: `私は毎朝、六時に起きます。顔を洗って、朝ごはんを食べます。
今日は天気がいいので、友達と公園へ行きます。
公園には大きな木があって、桜の花がきれいに咲いています。
お昼は近くのレストランでカレーを食べました。とても美味しかったです。

駅から学校まで、歩いて十分ぐらいです。
先生は親切で、授業はいつも楽しいです。
放課後は図書館で本を読んだり、日本語の勉強をしたりします。`,
	},
];

/**
 * How many example texts `addExampleTexts` added, found already in the library, or could not add.
 */
export type ExampleTextsResult = { added: number; duplicates: number; failed: number };

/** Adds the example texts, each under the title `titleOf` gives; ones already there are counted, not added again. */
export async function addExampleTexts(
	library: TextLibrary,
	titleOf: (id: ExampleTextId) => string,
): Promise<ExampleTextsResult> {
	const result: ExampleTextsResult = { added: 0, duplicates: 0, failed: 0 };
	for (const text of EXAMPLE_TEXTS) {
		const added = await library.add({
			content: text.content,
			source: "paste",
			title: titleOf(text.id),
		});
		if (!added.ok) result.failed += 1;
		else if (added.duplicate) result.duplicates += 1;
		else result.added += 1;
	}
	return result;
}

/**
 * Whether all three example texts are already in the library, whatever title they were saved
 * under (and in whatever language the app was then): each is looked for by its first line.
 */
export async function hasExampleTexts(library: TextLibrary): Promise<boolean> {
	for (const text of EXAMPLE_TEXTS) {
		const firstLine = text.content.split("\n")[0];
		const found = await library.search(firstLine);
		if (found.length === 0) return false;
	}
	return true;
}
