import { parseCardText } from "./parse";

/**
 * The example cards, written in the same file format the import reads, so they also show how to
 * write your own. Every back is what a learner would type: the English meaning first, then other
 * accepted answers, and the romaji at the end (so you can answer in English or in romaji). The last deck has no backs: those are front-only cards, answered yes or no.
 */
export const EXAMPLE_CARDS = `#deck: Examples::Hiragana words
ねこ::cat|neko
いぬ::dog|inu
さかな::fish|sakana
とり::bird|tori
みず::water|mizu
やま::mountain|yama
かわ::river|kawa
そら::sky|sora
うみ::sea|ocean|umi
はな::flower|hana
くるま::car|kuruma
ほん::book|hon
てがみ::letter|tegami
あめ::rain|ame
ゆき::snow|yuki
つき::moon|tsuki
ひと::person|hito
ごはん::rice|meal|gohan
おちゃ::tea|green tea|ocha
たまご::egg|tamago

#deck: Examples::Katakana words
コーヒー::coffee|koohii|kohi
テレビ::television|tv|terebi
パン::bread|pan
ミルク::milk|miruku
ホテル::hotel|hoteru
カメラ::camera|kamera
ギター::guitar|gitaa|gita
ピアノ::piano
タクシー::taxi|takushii|takushi
ビール::beer|biiru|biru
ケーキ::cake|keeki|keki
ペン::pen
ノート::notebook|nooto|noto
ドア::door|doa
バス::bus|basu
レストラン::restaurant|resutoran
コンピューター::computer|konpyuutaa|konpyuta
スポーツ::sports|sport|supootsu|supotsu
テニス::tennis|tenisu
アイスクリーム::ice cream|aisukuriimu|aisukurimu

#deck: Examples::Kanji words
日本::Japan|nihon|nippon
水::water|mizu|sui
火::fire|hi|ka
山::mountain|yama|san
川::river|kawa|sen
人::person|hito|jin
大きい::big|large|ookii|okii
小さい::small|little|chiisai
食べる::to eat|eat|taberu
飲む::to drink|drink|nomu
学校::school|gakkou|gakko
先生::teacher|sensei
学生::student|gakusei
電車::train|densha
月::moon|month|tsuki|getsu
本::book|hon
友達::friend|tomodachi
時間::time|jikan
今日::today|kyou|kyo
天気::weather|tenki

#deck: Examples::Front only
#tags: recall
桜
鉄道
図書館
勉強
お願いします
`;

/** How many cards the examples hold. */
export const EXAMPLE_COUNT = parseCardText(EXAMPLE_CARDS).cards.length;

export const EXAMPLE_DECK_NAMES = [
	"Hiragana words",
	"Katakana words",
	"Kanji words",
	"Front only",
] as const;
