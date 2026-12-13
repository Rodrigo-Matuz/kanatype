import { expect, test } from "bun:test";
import {
	EXAMPLE_CARDS,
	EXAMPLE_CARDS_PT,
	EXAMPLE_DECK_NAMES,
	exampleCards,
	hasExampleCards,
} from "./examples";
import { importCardFiles, importCardText } from "./importFile";
import { createMemoryCardLibrary } from "./library";
import { parseCardText } from "./parse";

const parsed = parseCardText(EXAMPLE_CARDS);
const deck = (name: string) => parsed.cards.filter((card) => card.deck[1] === name);

test("the examples read without a single problem", () => {
	expect(parsed.issues).toEqual([]);
	expect(parsed.cards.every((card) => card.deck[0] === "Examples")).toBe(true);
	expect([...new Set(parsed.cards.map((card) => card.deck[1]))]).toEqual([...EXAMPLE_DECK_NAMES]);
});

test("each deck holds what its name says", () => {
	const hiragana = /^[\u3041-\u3096ー]+$/;
	const katakana = /^[\u30A1-\u30FAー]+$/;
	expect(deck("Hiragana words").length).toBeGreaterThanOrEqual(20);
	expect(deck("Hiragana words").every((card) => hiragana.test(card.front))).toBe(true);
	expect(deck("Katakana words").length).toBeGreaterThanOrEqual(20);
	expect(deck("Katakana words").every((card) => katakana.test(card.front))).toBe(true);
	expect(deck("Kanji words").length).toBeGreaterThanOrEqual(20);
	expect(deck("Kanji words").every((card) => /[\u4E00-\u9FFF]/.test(card.front))).toBe(true);
});

test("normal decks have backs, the front-only deck has none", () => {
	for (const name of ["Hiragana words", "Katakana words", "Kanji words"]) {
		expect(deck(name).every((card) => card.answers.length > 0)).toBe(true);
	}
	expect(deck("No answer").length).toBeGreaterThanOrEqual(5);
	expect(deck("No answer").every((card) => card.answers.length === 0)).toBe(true);
	expect(deck("No answer").every((card) => card.tags.includes("recall"))).toBe(true);
});

test("no front is repeated inside a deck, and no answer is empty or has stray spaces", () => {
	for (const name of EXAMPLE_DECK_NAMES) {
		const fronts = deck(name).map((card) => card.front);
		expect(new Set(fronts).size).toBe(fronts.length);
	}
	for (const card of parsed.cards) {
		for (const answer of card.answers) expect(answer).toBe(answer.trim());
	}
});

test("adding the examples twice adds them once", async () => {
	const library = createMemoryCardLibrary();
	const first = await importCardText(library, "examples", EXAMPLE_CARDS);
	expect(first.added).toBe(parsed.cards.length);
	const second = await importCardText(library, "examples", EXAMPLE_CARDS);
	expect(second).toMatchObject({ added: 0, duplicates: parsed.cards.length });
});

const file = (name: string, content: string | Uint8Array) => ({
	name,
	bytes: async () => (typeof content === "string" ? new TextEncoder().encode(content) : content),
});

test("files are read in any common encoding, with a result for each", async () => {
	const library = createMemoryCardLibrary();
	const json = JSON.stringify({
		deck: "J",
		cards: [{ front: "犬", back: "dog" }, { front: "x" }, { back: "y" }],
	});
	const { items } = await importCardFiles(library, [
		file("a.txt", "猫::cat\n犬::dog|hound\nbad line with no front::\n::oops"),
		file("b.json", json),
		file("empty.txt", ""),
		file("big.txt", new Uint8Array(3 * 1024 * 1024).fill(97)),
		file("binary.bin", new Uint8Array([0, 1, 2, 0, 0, 255, 0, 3])),
	]);
	expect(items[0]).toMatchObject({ name: "a.txt", added: 3 });
	expect(items[0].issues.map((issue) => [issue.line, issue.code])).toEqual([[4, "emptyFront"]]);
	expect(items[1]).toMatchObject({ added: 2 });
	expect(items[1].issues.map((issue) => issue.code)).toEqual(["emptyFront"]);
	expect(items[2].failed).toBe("empty");
	expect(items[3].failed).toBe("too-large");
	expect(items[4].failed).toBe("binary");
	expect((await library.list()).length).toBe(5);
});

test("files past the limit are counted, not read", async () => {
	const library = createMemoryCardLibrary();
	const many = Array.from({ length: 52 }, (_, i) => file(`f${i}.txt`, `c${i}::a`));
	const { items, unread } = await importCardFiles(library, many);
	expect(items).toHaveLength(50);
	expect(unread).toBe(2);
});

test("a file that cannot be read says so and the rest still import", async () => {
	const library = createMemoryCardLibrary();
	const { items } = await importCardFiles(library, [
		{ name: "broken.txt", bytes: async () => Promise.reject(new Error("denied")) },
		file("ok.txt", "a::b"),
	]);
	expect(items[0].failed).toBe("unreadable");
	expect(items[1].added).toBe(1);
});

test("every normal example accepts its romaji as well as the English meaning", () => {
	for (const name of ["Hiragana words", "Katakana words", "Kanji words"]) {
		for (const card of deck(name)) {
			const last = card.answers[card.answers.length - 1];
			expect(last, card.front).toMatch(/^[a-z]+$/);
			// The meaning and the romaji; a word spelt the same in both (piano, pen) lists it once.
			if (card.answers.length === 1)
				expect(card.answers[0], card.front).toBe(last.toLowerCase());
		}
	}
});

test("typing the romaji of an example earns full marks, and so does the meaning", async () => {
	const { matchAnswer } = await import("./match");
	const neko = parsed.cards.find((card) => card.front === "ねこ");
	expect(matchAnswer("neko", neko?.answers ?? []).verdict).toBe("exact");
	expect(matchAnswer("Cat", neko?.answers ?? []).verdict).toBe("exact");
	const coffee = parsed.cards.find((card) => card.front === "コーヒー");
	expect(matchAnswer("koohii", coffee?.answers ?? []).score).toBe(1);
});

// --- The Portuguese set: the same shape, in Portuguese ---------------------------------------------

const pt = exampleCards("pt-BR");
const ptParsed = parseCardText(pt.text);
const ptDeck = (name: string) => ptParsed.cards.filter((card) => card.deck[1] === name);

test("each language gets its own set, and an unknown language gets English", () => {
	expect(exampleCards("en").text).toBe(EXAMPLE_CARDS);
	expect(pt.text).toBe(EXAMPLE_CARDS_PT);
	expect(pt.count).toBe(ptParsed.cards.length);
	expect(pt.count).toBe(parsed.cards.length);
	expect(pt.root).toBe("Exemplos");
});

test("the Portuguese examples read cleanly, in the same four decks as the English ones", () => {
	expect(ptParsed.issues).toEqual([]);
	expect(ptParsed.cards.every((card) => card.deck[0] === "Exemplos")).toBe(true);
	expect([...new Set(ptParsed.cards.map((card) => card.deck[1]))]).toEqual([...pt.deckNames]);
	// Same fronts, in the same order, as the English set.
	expect(ptParsed.cards.map((card) => card.front)).toEqual(
		parsed.cards.map((card) => card.front),
	);
	const hiragana = /^[ぁ-ゖー]+$/;
	const katakana = /^[ァ-ヺー]+$/;
	expect(ptDeck("Palavras em hiragana").every((card) => hiragana.test(card.front))).toBe(true);
	expect(ptDeck("Palavras em katakana").every((card) => katakana.test(card.front))).toBe(true);
	expect(ptDeck("Palavras em kanji").every((card) => /[一-鿿]/.test(card.front))).toBe(true);
	expect(ptDeck("Sem resposta").every((card) => card.answers.length === 0)).toBe(true);
	expect(ptDeck("Sem resposta").every((card) => card.tags.includes("recall"))).toBe(true);
});

test("every Portuguese card has its meaning first and its romaji last, with no stray spaces", () => {
	for (const name of ["Palavras em hiragana", "Palavras em katakana", "Palavras em kanji"]) {
		for (const card of ptDeck(name)) {
			const last = card.answers[card.answers.length - 1];
			expect(last, card.front).toMatch(/^[a-z]+$/);
			for (const answer of card.answers) expect(answer).toBe(answer.trim());
			// The first answer is Portuguese, not the English one (apart from words spelt the same).
			const english = parsed.cards.find((c) => c.front === card.front)?.answers[0];
			if (card.answers.length > 1 && english && !["hotel", "piano"].includes(english)) {
				expect(card.answers[0].toLowerCase(), card.front).not.toBe(english.toLowerCase());
			}
		}
	}
});

test("a Portuguese example typed with its accents is exact, without them close, or by its romaji exact", async () => {
	const { matchAnswer, CLOSE } = await import("./match");
	const find = (front: string) =>
		ptParsed.cards.find((card) => card.front === front)?.answers ?? [];
	expect(matchAnswer("Água", find("みず")).verdict).toBe("exact");
	expect(matchAnswer("cão", find("いぬ")).verdict).toBe("exact");
	for (const [typed, front] of [
		["agua", "水"],
		["cao", "いぬ"],
		["onibus", "バス"],
		["cha", "おちゃ"],
	] as const) {
		const result = matchAnswer(typed, find(front));
		expect(result.verdict, typed).toBe("close");
		expect(result.score).toBeGreaterThanOrEqual(CLOSE);
	}
	expect(matchAnswer("neko", find("ねこ")).verdict).toBe("exact");
	expect(matchAnswer("cat", find("ねこ")).verdict).not.toBe("exact");
});

test("adding the Portuguese examples twice adds them once, and the two sets live side by side", async () => {
	const library = createMemoryCardLibrary();
	expect((await importCardText(library, "examples", pt.text)).added).toBe(pt.count);
	expect(await importCardText(library, "examples", pt.text)).toMatchObject({
		added: 0,
		duplicates: pt.count,
	});
	expect((await importCardText(library, "examples", EXAMPLE_CARDS)).added).toBe(
		parsed.cards.length,
	);
});

test("the examples count as added only when every one of their folders is there, in that language", async () => {
	const library = createMemoryCardLibrary();
	expect(hasExampleCards(await library.decks(), "en")).toBe(false);
	await importCardText(library, "examples", exampleCards("en").text);
	const decks = await library.decks();
	expect(hasExampleCards(decks, "en")).toBe(true);
	// The Portuguese examples are a different set, so they are still on offer.
	expect(hasExampleCards(decks, "pt-BR")).toBe(false);
	// A folder of the learner's own with the same root name does not count as the examples.
	const own = createMemoryCardLibrary();
	await importCardText(own, "mine", "#deck: Examples::Mine\nneko::cat");
	expect(hasExampleCards(await own.decks(), "en")).toBe(false);
});
