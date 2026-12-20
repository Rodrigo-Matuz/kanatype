import type { Language } from "@/i18n/translation";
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

#deck: Examples::No answer
#tags: recall
桜
鉄道
図書館
勉強
お願いします
`;

/** How many cards the examples hold. */
export const EXAMPLE_COUNT = parseCardText(EXAMPLE_CARDS).cards.length;

/**
 * The names of the decks inside the "Examples" folder of the English example cards, in file order.
 */
export const EXAMPLE_DECK_NAMES = [
	"Hiragana words",
	"Katakana words",
	"Kanji words",
	"No answer",
] as const;

/**
 * The same cards for Portuguese speakers: the meaning in Portuguese first, then other accepted
 * words, and the romaji last. A missing accent still counts as close ("agua" for "água" scores 95%).
 */
export const EXAMPLE_CARDS_PT = `#deck: Exemplos::Palavras em hiragana
ねこ::gato|neko
いぬ::cachorro|cão|inu
さかな::peixe|sakana
とり::pássaro|ave|tori
みず::água|mizu
やま::montanha|yama
かわ::rio|kawa
そら::céu|sora
うみ::mar|umi
はな::flor|hana
くるま::carro|kuruma
ほん::livro|hon
てがみ::carta|tegami
あめ::chuva|ame
ゆき::neve|yuki
つき::lua|tsuki
ひと::pessoa|hito
ごはん::arroz|refeição|gohan
おちゃ::chá|chá verde|ocha
たまご::ovo|tamago

#deck: Exemplos::Palavras em katakana
コーヒー::café|koohii|kohi
テレビ::televisão|tevê|tv|terebi
パン::pão|pan
ミルク::leite|miruku
ホテル::hotel|hoteru
カメラ::câmera|kamera
ギター::violão|guitarra|gitaa|gita
ピアノ::piano
タクシー::táxi|takushii|takushi
ビール::cerveja|biiru|biru
ケーキ::bolo|keeki|keki
ペン::caneta|pen
ノート::caderno|nooto|noto
ドア::porta|doa
バス::ônibus|basu
レストラン::restaurante|resutoran
コンピューター::computador|konpyuutaa|konpyuta
スポーツ::esporte|esportes|supootsu|supotsu
テニス::tênis|tenisu
アイスクリーム::sorvete|aisukuriimu|aisukurimu

#deck: Exemplos::Palavras em kanji
日本::Japão|nihon|nippon
水::água|mizu|sui
火::fogo|hi|ka
山::montanha|yama|san
川::rio|kawa|sen
人::pessoa|hito|jin
大きい::grande|ookii|okii
小さい::pequeno|chiisai
食べる::comer|taberu
飲む::beber|nomu
学校::escola|gakkou|gakko
先生::professor|professora|sensei
学生::estudante|aluno|gakusei
電車::trem|densha
月::lua|mês|tsuki|getsu
本::livro|hon
友達::amigo|amiga|tomodachi
時間::tempo|hora|jikan
今日::hoje|kyou|kyo
天気::clima|tempo|tenki

#deck: Exemplos::Sem resposta
#tags: recall
桜
鉄道
図書館
勉強
お願いします
`;

/**
 * The names of the decks inside the "Exemplos" folder of the Portuguese example cards, in file
 * order.
 */
export const EXAMPLE_DECK_NAMES_PT = [
	"Palavras em hiragana",
	"Palavras em katakana",
	"Palavras em kanji",
	"Sem resposta",
] as const;

/**
 * One language's example cards, as returned by `exampleCards`: the file text to import and what it
 * contains.
 */
export type ExampleSet = {
	text: string;
	/** How many cards the set holds. */
	count: number;
	/** The folder all the example decks sit in, and the decks inside it. */
	root: string;
	deckNames: readonly string[];
};

const EXAMPLES_PT = {
	text: EXAMPLE_CARDS_PT,
	count: parseCardText(EXAMPLE_CARDS_PT).cards.length,
	root: "Exemplos",
	deckNames: EXAMPLE_DECK_NAMES_PT,
} satisfies ExampleSet;

const EXAMPLES_EN = {
	text: EXAMPLE_CARDS,
	count: EXAMPLE_COUNT,
	root: "Examples",
	deckNames: EXAMPLE_DECK_NAMES,
} satisfies ExampleSet;

/** The example cards in the learner's language; English for any language without its own. */
export function exampleCards(language: Language): ExampleSet {
	return language === "pt-BR" ? EXAMPLES_PT : EXAMPLES_EN;
}

/**
 * Whether the example cards of this language are in the library: every one of their folders is
 * there. (Adding them again is harmless, so a folder the learner deleted brings the offer back.)
 */
export function hasExampleCards(
	decks: readonly { path: readonly string[] }[],
	language: Language,
): boolean {
	const { root, deckNames } = exampleCards(language);
	return deckNames.every((name) =>
		decks.some(
			(deck) => deck.path.length === 2 && deck.path[0] === root && deck.path[1] === name,
		),
	);
}
