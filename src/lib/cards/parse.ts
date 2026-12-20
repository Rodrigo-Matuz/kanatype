/**
 * Reads cards from a file the learner brings. Two formats:
 *
 * Text, one card per line:
 *   #deck: Japanese::Food        sets the deck for the cards below (Deck::Subdeck)
 *   #tags: n5 food               sets the tags for the cards below (spaces or commas)
 *   # any other line starting with # is a comment
 *   front::answer one|answer two a card; `|` separates accepted answers, `\|` is a literal bar
 *   front                        a line with no `::` is a simple card (front only)
 *
 * JSON: a list of cards, or an object with `deck`, `tags` and `cards`:
 *   [{ "front": "犬", "back": "dog|hound", "deck": "Animals", "tags": ["n5"] }]
 *
 * Nothing here throws: a bad line becomes an issue with its line number and the rest still
 * imports. Limits keep a huge or hostile file from freezing the app.
 */

export type ParsedCard = {
	/** Deck path, outermost first (`Japanese::Food` is `["Japanese", "Food"]`). Empty = no deck. */
	deck: string[];
	tags: string[];
	front: string;
	/** Accepted answers; empty for a simple card (front only). */
	answers: string[];
};

/**
 * Why a line or entry of a card file was skipped, or why the whole file was rejected
 * (`fileTooLarge`, `badJson`, `notCards`; those come with line 0).
 */
export type IssueCode =
	| "emptyFront"
	| "frontTooLong"
	| "answerTooLong"
	| "tooManyAnswers"
	| "tooManyCards"
	| "fileTooLarge"
	| "badJson"
	| "notCards";

/**
 * One problem found while reading a card file; the card it concerns is left out and the rest still
 * import.
 */
export type ParseIssue = {
	/** 1-based line (text) or entry number (JSON); 0 for a problem with the whole file. */
	line: number;
	code: IssueCode;
};

/**
 * What reading a card file gives: the cards that were valid and an issue for each thing that was
 * not.
 */
export type ParseResult = { cards: ParsedCard[]; issues: ParseIssue[] };

/**
 * The longest file text that is read, in characters (UTF-16 code units); a longer one is rejected
 * whole.
 */
export const MAX_FILE_CHARS = 1_000_000;
/** The most cards read from one file; reading stops there. */
export const MAX_CARDS = 5000;
/** The longest front of a card, in characters. */
export const MAX_FRONT = 500;
/** The longest single accepted answer, in characters. */
export const MAX_ANSWER = 500;
/** The most accepted answers one card may have. */
export const MAX_ANSWERS = 20;
/** The most tags kept for one card; extra tags are dropped. */
export const MAX_TAGS = 10;
/** The longest tag, in characters; a longer one is cut. */
export const MAX_TAG_LENGTH = 30;
/** The most levels in a deck path; deeper parts are dropped. */
export const MAX_DECK_DEPTH = 5;
/** The longest name of one deck level, in characters; a longer one is cut. */
export const MAX_DECK_PART = 60;

/**
 * The parts of a deck name written as `Japanese::Food`: trimmed, each cut to `MAX_DECK_PART`
 * characters, empty parts dropped, at most `MAX_DECK_DEPTH` parts.
 */
export function parseDeckName(text: string): string[] {
	return text
		.split("::")
		.map((part) => part.trim().slice(0, MAX_DECK_PART))
		.filter(Boolean)
		.slice(0, MAX_DECK_DEPTH);
}

/**
 * Tags from text separated by spaces or commas: lowercased, each cut to `MAX_TAG_LENGTH`
 * characters, without repeats, at most `MAX_TAGS`.
 */
export function parseTags(text: string): string[] {
	const seen = new Set<string>();
	for (const raw of text.split(/[\s,]+/)) {
		const tag = raw.trim().toLowerCase().slice(0, MAX_TAG_LENGTH);
		if (tag) seen.add(tag);
	}
	return [...seen].slice(0, MAX_TAGS);
}

/** Splits on `|` that is not escaped as `\|`, and unescapes. */
export function splitAnswers(text: string): string[] {
	const parts: string[] = [];
	let current = "";
	for (let i = 0; i < text.length; i++) {
		const char = text[i];
		if (char === "\\" && text[i + 1] === "|") {
			current += "|";
			i++;
		} else if (char === "|") {
			parts.push(current);
			current = "";
		} else {
			current += char;
		}
	}
	parts.push(current);
	return parts.map((part) => part.trim()).filter(Boolean);
}

/**
 * Builds one card with its front trimmed. Returns null and adds an issue for `line` when the front
 * is empty or too long, there are too many answers or an answer is too long.
 */
function makeCard(
	deck: string[],
	tags: string[],
	front: string,
	answers: string[],
	line: number,
	issues: ParseIssue[],
): ParsedCard | null {
	const trimmed = front.trim();
	if (!trimmed) {
		issues.push({ line, code: "emptyFront" });
		return null;
	}
	if (trimmed.length > MAX_FRONT) {
		issues.push({ line, code: "frontTooLong" });
		return null;
	}
	if (answers.length > MAX_ANSWERS) {
		issues.push({ line, code: "tooManyAnswers" });
		return null;
	}
	if (answers.some((answer) => answer.length > MAX_ANSWER)) {
		issues.push({ line, code: "answerTooLong" });
		return null;
	}
	return { deck, tags, front: trimmed, answers };
}

/** A card typed into the form: the same checks as a line in a file. */
export function buildCard(input: {
	front: string;
	answers: string;
	deck: string;
	tags: string;
}): { card: ParsedCard } | { issue: IssueCode } {
	const issues: ParseIssue[] = [];
	const card = makeCard(
		parseDeckName(input.deck),
		parseTags(input.tags),
		input.front,
		splitAnswers(input.answers),
		1,
		issues,
	);
	return card ? { card } : { issue: issues[0].code };
}

/** A card whose parts are already separate (a tool call from an assistant): the same checks, and no `|` splitting. */
export function buildCardParts(input: {
	front: string;
	answers: readonly string[];
	deck: string;
	tags: readonly string[];
}): { card: ParsedCard } | { issue: IssueCode } {
	const issues: ParseIssue[] = [];
	const answers = input.answers.map((answer) => answer.trim()).filter(Boolean);
	const card = makeCard(
		parseDeckName(input.deck),
		parseTags(input.tags.join(" ")),
		input.front,
		answers,
		1,
		issues,
	);
	return card ? { card } : { issue: issues[0].code };
}

/**
 * Reads the text format described at the top of this file. Never throws. A text over
 * `MAX_FILE_CHARS` gives no cards and one `fileTooLarge` issue (line 0); reading stops at
 * `MAX_CARDS` with a `tooManyCards` issue. `#deck:` and `#tags:` lines apply to the cards below
 * them, and a leading byte order mark is ignored.
 */
export function parseCardText(text: string): ParseResult {
	const cards: ParsedCard[] = [];
	const issues: ParseIssue[] = [];
	if (text.length > MAX_FILE_CHARS) return { cards, issues: [{ line: 0, code: "fileTooLarge" }] };

	let deck: string[] = [];
	let tags: string[] = [];
	const lines = text.replace(/^\uFEFF/, "").split(/\r\n|\r|\n/);
	for (const [index, raw] of lines.entries()) {
		const line = raw.trim();
		if (!line) continue;
		if (line.startsWith("#")) {
			const header = /^#\s*(deck|tags)\s*:(.*)$/i.exec(line);
			if (header) {
				if (header[1].toLowerCase() === "deck") deck = parseDeckName(header[2]);
				else tags = parseTags(header[2]);
			}
			continue;
		}
		if (cards.length >= MAX_CARDS) {
			issues.push({ line: index + 1, code: "tooManyCards" });
			break;
		}
		const split = line.indexOf("::");
		const front = split === -1 ? line : line.slice(0, split);
		const answers = split === -1 ? [] : splitAnswers(line.slice(split + 2));
		const card = makeCard(deck, tags, front, answers, index + 1, issues);
		if (card) cards.push(card);
	}
	return { cards, issues };
}

type JsonCard = {
	front?: unknown;
	back?: unknown;
	deck?: unknown;
	tags?: unknown;
};

/** True for an object that is not null and not an array. */
function isRecord(value: unknown): value is Record<string, unknown> {
	return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Tags from a JSON value: a string, or a list whose non-text entries are dropped. Anything else
 * gives no tags.
 */
function tagsFrom(value: unknown): string[] {
	if (typeof value === "string") return parseTags(value);
	if (Array.isArray(value))
		return parseTags(value.filter((tag) => typeof tag === "string").join(" "));
	return [];
}

/**
 * Answers from a JSON `back` value: a string is split on `|` like the text format; a list keeps
 * its non-empty strings, trimmed, without splitting them. Anything else gives no answers.
 */
function answersFrom(value: unknown): string[] {
	if (typeof value === "string") return splitAnswers(value);
	if (Array.isArray(value)) {
		return value
			.filter((answer): answer is string => typeof answer === "string")
			.map((answer) => answer.trim())
			.filter(Boolean);
	}
	return [];
}

/**
 * Reads the JSON format described at the top of this file. Never throws. Invalid JSON gives a
 * `badJson` issue and JSON that is neither a list nor an object with a `cards` list gives
 * `notCards` (both line 0); an entry without a text `front` is an `emptyFront` issue numbered from
 * 1. A card's own `deck` and `tags` replace the file's, and reading stops at `MAX_CARDS`.
 */
export function parseCardJson(text: string): ParseResult {
	const cards: ParsedCard[] = [];
	const issues: ParseIssue[] = [];
	if (text.length > MAX_FILE_CHARS) return { cards, issues: [{ line: 0, code: "fileTooLarge" }] };

	let data: unknown;
	try {
		data = JSON.parse(text.replace(/^\uFEFF/, ""));
	} catch {
		return { cards, issues: [{ line: 0, code: "badJson" }] };
	}

	let list: unknown;
	let fileDeck: string[] = [];
	let fileTags: string[] = [];
	if (Array.isArray(data)) {
		list = data;
	} else if (isRecord(data) && Array.isArray(data.cards)) {
		list = data.cards;
		fileDeck = typeof data.deck === "string" ? parseDeckName(data.deck) : [];
		fileTags = tagsFrom(data.tags);
	} else {
		return { cards, issues: [{ line: 0, code: "notCards" }] };
	}

	for (const [index, entry] of (list as unknown[]).entries()) {
		if (cards.length >= MAX_CARDS) {
			issues.push({ line: index + 1, code: "tooManyCards" });
			break;
		}
		if (!isRecord(entry) || typeof (entry as JsonCard).front !== "string") {
			issues.push({ line: index + 1, code: "emptyFront" });
			continue;
		}
		const item = entry as JsonCard;
		const deck = typeof item.deck === "string" ? parseDeckName(item.deck) : fileDeck;
		const tags = item.tags === undefined ? fileTags : tagsFrom(item.tags);
		const card = makeCard(
			deck,
			tags,
			item.front as string,
			answersFrom(item.back),
			index + 1,
			issues,
		);
		if (card) cards.push(card);
	}
	return { cards, issues };
}

/** Picks the format from the text itself: JSON starts with `[` or `{`. */
export function parseCardFile(text: string): ParseResult {
	const start = text.replace(/^\uFEFF/, "").trimStart()[0];
	return start === "[" || start === "{" ? parseCardJson(text) : parseCardText(text);
}
