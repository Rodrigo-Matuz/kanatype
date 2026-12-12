import { expect, test } from "bun:test";
import {
	buildCard,
	MAX_ANSWER,
	MAX_ANSWERS,
	MAX_CARDS,
	MAX_FILE_CHARS,
	MAX_FRONT,
	parseCardFile,
	parseCardJson,
	parseCardText,
	parseDeckName,
	parseTags,
	splitAnswers,
} from "./parse";

test("a line is front::answers, and a line with no :: is a simple card", () => {
	const { cards, issues } = parseCardText("犬::dog|hound|puppy\n猫\nねこ::cat");
	expect(issues).toEqual([]);
	expect(cards.map((c) => [c.front, c.answers])).toEqual([
		["犬", ["dog", "hound", "puppy"]],
		["猫", []],
		["ねこ", ["cat"]],
	]);
});

test("answers keep an escaped bar and drop empty ones", () => {
	expect(splitAnswers("a|b")).toEqual(["a", "b"]);
	expect(splitAnswers("a\\|b|c")).toEqual(["a|b", "c"]);
	expect(splitAnswers(" a | | b ")).toEqual(["a", "b"]);
	expect(splitAnswers("")).toEqual([]);
	// Only the first :: separates; later ones belong to the answer.
	expect(parseCardText("q::a::b").cards[0].answers).toEqual(["a::b"]);
	expect(parseCardText("q::").cards[0].answers).toEqual([]);
});

test("#deck and #tags headers apply to the cards below until changed", () => {
	const text = [
		"#deck: Japanese::Food",
		"#tags: N5, Food",
		"米::rice",
		"#deck: Japanese::Animals",
		"#tags:",
		"犬::dog",
		"# just a comment",
		"#decks: not a header",
		"猫::cat",
	].join("\n");
	const { cards, issues } = parseCardText(text);
	expect(issues).toEqual([]);
	expect(cards.map((c) => [c.deck, c.tags])).toEqual([
		[
			["Japanese", "Food"],
			["n5", "food"],
		],
		[["Japanese", "Animals"], []],
		[["Japanese", "Animals"], []],
	]);
});

test("deck names and tags are cleaned and limited", () => {
	expect(parseDeckName(" A :: B ::  :: C ")).toEqual(["A", "B", "C"]);
	expect(parseDeckName("1::2::3::4::5::6::7")).toHaveLength(5);
	expect(parseDeckName("x".repeat(500))[0]).toHaveLength(60);
	expect(parseTags("a A, b  a,,c")).toEqual(["a", "b", "c"]);
	expect(parseTags(Array.from({ length: 40 }, (_, i) => `t${i}`).join(" "))).toHaveLength(10);
});

test("bad lines become issues with their line number and the rest still imports", () => {
	const text = [
		"ok::fine",
		"::no front",
		`${"x".repeat(MAX_FRONT + 1)}::too long`,
		`q::${"y".repeat(MAX_ANSWER + 1)}`,
		`q::${Array.from({ length: MAX_ANSWERS + 1 }, (_, i) => `a${i}`).join("|")}`,
		"",
		"last::one",
	].join("\n");
	const { cards, issues } = parseCardText(text);
	expect(cards.map((c) => c.front)).toEqual(["ok", "last"]);
	expect(issues).toEqual([
		{ line: 2, code: "emptyFront" },
		{ line: 3, code: "frontTooLong" },
		{ line: 4, code: "answerTooLong" },
		{ line: 5, code: "tooManyAnswers" },
	]);
});

test("windows line endings and a byte order mark are fine", () => {
	const { cards } = parseCardText("\uFEFF#deck: A\r\n犬::dog\r\n猫::cat\r\n");
	expect(cards).toHaveLength(2);
	expect(cards[0].deck).toEqual(["A"]);
});

test("a file with too many cards stops at the limit and says so", () => {
	const text = Array.from({ length: MAX_CARDS + 5 }, (_, i) => `q${i}::a`).join("\n");
	const { cards, issues } = parseCardText(text);
	expect(cards).toHaveLength(MAX_CARDS);
	expect(issues).toEqual([{ line: MAX_CARDS + 1, code: "tooManyCards" }]);
});

test("an oversized file is refused before anything is read", () => {
	const big = "a".repeat(MAX_FILE_CHARS + 1);
	expect(parseCardText(big)).toEqual({ cards: [], issues: [{ line: 0, code: "fileTooLarge" }] });
	expect(parseCardJson(big).issues).toEqual([{ line: 0, code: "fileTooLarge" }]);
});

test("json: a list of cards, back as text or as a list", () => {
	const { cards, issues } = parseCardJson(
		JSON.stringify([
			{ front: "犬", back: "dog|hound", deck: "Animals::Pets", tags: ["N5", "pet"] },
			{ front: "猫", back: ["cat", "kitty"] },
			{ front: "鳥" },
		]),
	);
	expect(issues).toEqual([]);
	expect(cards.map((c) => [c.front, c.answers, c.deck, c.tags])).toEqual([
		["犬", ["dog", "hound"], ["Animals", "Pets"], ["n5", "pet"]],
		["猫", ["cat", "kitty"], [], []],
		["鳥", [], [], []],
	]);
});

test("json: an object can give a deck and tags for every card", () => {
	const { cards } = parseCardJson(
		JSON.stringify({
			deck: "Food",
			tags: "n5 food",
			cards: [
				{ front: "米", back: "rice" },
				{ front: "水", back: "water", deck: "Drinks" },
			],
		}),
	);
	expect(cards.map((c) => [c.deck, c.tags])).toEqual([
		[["Food"], ["n5", "food"]],
		[["Drinks"], ["n5", "food"]],
	]);
});

test("json: bad files and bad entries are reported, never thrown", () => {
	expect(parseCardJson("{not json").issues).toEqual([{ line: 0, code: "badJson" }]);
	expect(parseCardJson('{"hello": 1}').issues).toEqual([{ line: 0, code: "notCards" }]);
	expect(parseCardJson("42").issues).toEqual([{ line: 0, code: "notCards" }]);
	const { cards, issues } = parseCardJson(
		JSON.stringify([{ front: "a", back: "b" }, 7, { back: "x" }, { front: "" }]),
	);
	expect(cards).toHaveLength(1);
	expect(issues).toEqual([
		{ line: 2, code: "emptyFront" },
		{ line: 3, code: "emptyFront" },
		{ line: 4, code: "emptyFront" },
	]);
});

test("the format is chosen from the content", () => {
	expect(parseCardFile('[{"front":"a","back":"b"}]').cards).toHaveLength(1);
	expect(parseCardFile('  \n[{"front":"a"}]').cards).toHaveLength(1);
	expect(parseCardFile("a::b").cards).toHaveLength(1);
});

test("a card typed into the form follows the same rules as a file line", () => {
	expect(
		buildCard({ front: " 犬 ", answers: "dog | hound", deck: "A :: B", tags: "N5 pet" }),
	).toEqual({
		card: { front: "犬", answers: ["dog", "hound"], deck: ["A", "B"], tags: ["n5", "pet"] },
	});
	expect(buildCard({ front: "犬", answers: "", deck: "", tags: "" })).toEqual({
		card: { front: "犬", answers: [], deck: [], tags: [] },
	});
	expect(buildCard({ front: "  ", answers: "x", deck: "", tags: "" })).toEqual({
		issue: "emptyFront",
	});
	expect(
		buildCard({ front: "x".repeat(MAX_FRONT + 1), answers: "", deck: "", tags: "" }),
	).toEqual({
		issue: "frontTooLong",
	});
});
