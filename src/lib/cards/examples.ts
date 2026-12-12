import { parseCardText } from "./parse";

/**
 * The example cards, written in the same file format the import reads, so they also show how to
 * write your own. Every back is what a learner would type in English; a few have two accepted
 * answers. The last deck has no backs: those are front-only cards, answered yes or no.
 */
export const EXAMPLE_CARDS = `#deck: Examples::Hiragana words
ねこ::cat
いぬ::dog
さかな::fish
とり::bird
みず::water
やま::mountain
かわ::river
そら::sky
うみ::sea|ocean
はな::flower
くるま::car
ほん::book
てがみ::letter
あめ::rain
ゆき::snow
つき::moon
ひと::person
ごはん::rice|meal
おちゃ::tea|green tea
たまご::egg

#deck: Examples::Katakana words
コーヒー::coffee
テレビ::television|tv
パン::bread
ミルク::milk
ホテル::hotel
カメラ::camera
ギター::guitar
ピアノ::piano
タクシー::taxi
ビール::beer
ケーキ::cake
ペン::pen
ノート::notebook
ドア::door
バス::bus
レストラン::restaurant
コンピューター::computer
スポーツ::sports|sport
テニス::tennis
アイスクリーム::ice cream

#deck: Examples::Kanji words
日本::Japan
水::water
火::fire
山::mountain
川::river
人::person
大きい::big|large
小さい::small|little
食べる::to eat|eat
飲む::to drink|drink
学校::school
先生::teacher
学生::student
電車::train
月::moon|month
本::book
友達::friend
時間::time
今日::today
天気::weather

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
