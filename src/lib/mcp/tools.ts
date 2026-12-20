import { type CardLibrary, type CardRecord, deckKey } from "@/lib/cards/library";
import { buildCardParts, type IssueCode, parseDeckName, parseTags } from "@/lib/cards/parse";

/**
 * What an AI assistant can ask KanaType to do with the learner's cards. Every method here is
 * reached through the local bridge (`src-tauri/src/mcp`), which has already checked the token.
 *
 * Only card content ever leaves through these tools: the question, the accepted answers, the
 * folder and the labels. How well a card is known, practice history and results are never read.
 * Every change is shown to the learner first (`ask`) unless they chose "Always allow".
 */

export const MCP_METHODS = [
	"list_folders",
	"list_cards",
	"add_cards",
	"update_card",
	"delete_cards",
] as const;
/** The names of the card tools, from `MCP_METHODS`. */
export type McpMethod = (typeof MCP_METHODS)[number];

/**
 * The most cards one `add_cards` call may carry, and the most ids one `delete_cards` call may list;
 * more is refused as `bad_params`.
 */
export const MAX_BATCH = 200;
/** How many cards `list_cards` returns when `limit` is absent or 0. */
export const DEFAULT_LIST = 100;
/** The most cards one `list_cards` call returns; a larger `limit` is cut to this. */
export const MAX_LIST = 500;
/** How many cards a confirmation spells out; the rest are counted. */
export const PREVIEW_CARDS = 8;

/**
 * Why a tool request failed, as reported to the assistant: invalid parameters, the learner declined
 * (`denied`) or did not answer in time (`timeout`), an id matched nothing, a duplicate would result
 * (`conflict`), or any other error (`failed`).
 */
export type ToolErrorCode =
	| "bad_params"
	| "denied"
	| "timeout"
	| "not_found"
	| "conflict"
	| "failed";
/** A failed outcome: a `ToolErrorCode` and a message that is sent back to the assistant. */
export type ToolError = { code: ToolErrorCode; message: string };
/**
 * What a tool request ends in, either `ok` with a `result` for the assistant, or not `ok` with a
 * `ToolError`.
 */
export type ToolOutcome = { ok: true; result: unknown } | { ok: false; error: ToolError };

/** A card as the learner sees it in a confirmation, and as the assistant reads it. */
export type CardView = { question: string; answers: string[]; folder: string; labels: string[] };

/** A text an assistant wants to add, as the learner sees it before agreeing. */
export type TextPreview = { title: string; characters: number; preview: string; cut: boolean };

/** One edit to a text, shortened for the learner to read. */
export type TextEdit =
	| { kind: "replace"; from: string; to: string }
	| { kind: "append"; text: string }
	| { kind: "rewrite"; preview: string };

/**
 * A change an assistant asks for, in the shortened form the confirmation shows the learner; `kind`
 * says which change. It holds counts and a limited sample or clipped preview, not the whole
 * request.
 */
export type Change =
	| {
			kind: "update_text";
			title: string;
			/** The new title, or null when it stays. */
			newTitle: string | null;
			before: number;
			after: number;
			edits: TextEdit[];
			/** Edits left out of `edits` because there are many. */
			moreEdits: number;
	  }
	| { kind: "add_text"; text: TextPreview }
	/** Texts an assistant wants to delete: their titles and sizes, never their content. */
	| { kind: "delete_text"; total: number; sample: { title: string; characters: number }[] }
	| { kind: "add"; total: number; folders: string[]; sample: CardView[] }
	| { kind: "update"; before: CardView; after: CardView }
	| { kind: "delete"; total: number; sample: CardView[] };

/** The learner's answer to a confirmation. */
export type Verdict = "allow" | "deny" | "timeout";
/**
 * Shows a `Change` to the learner and resolves with their verdict. `runTool` and `runTextTool` call
 * it before changing anything unless "Always allow" is on; `confirmation` builds the real one.
 */
export type Ask = (change: Change) => Promise<Verdict>;

/** A failed outcome with this error code and message. */
export const fail = (code: ToolErrorCode, message: string): ToolOutcome => ({
	ok: false,
	error: { code, message },
});
/** A successful outcome carrying `result`. */
export const done = (result: unknown): ToolOutcome => ({ ok: true, result });

const REMIND =
	'Tell the user a confirmation appears in KanaType for each change, and that they can turn on "Always allow" in KanaType\'s Settings > AI assistants if they trust you with changes.';

const ISSUES: Record<IssueCode, string> = {
	emptyFront: "the question is empty",
	frontTooLong: "the question is longer than 500 characters",
	answerTooLong: "an answer is longer than 500 characters",
	tooManyAnswers: "there are more than 20 answers",
	tooManyCards: "there are too many cards",
	fileTooLarge: "the text is too large",
	badJson: "the text is not valid",
	notCards: "the text holds no cards",
};

/**
 * A card as the learner sees it in a confirmation: question, answers, folder key and labels,
 * without its id or memory.
 */
const view = (card: CardRecord): CardView => ({
	question: card.front,
	answers: card.answers,
	folder: deckKey(card.deck),
	labels: card.tags,
});

/** Exactly what an assistant may read of a card, plus the id it uses to edit or delete it. */
const listed = (card: CardRecord) => ({ id: card.id, ...view(card) });

/** True for an object that is not null and not an array. */
export const isObject = (value: unknown): value is Record<string, unknown> =>
	typeof value === "object" && value !== null && !Array.isArray(value);

/**
 * An error for a request that is not valid. Its message is sent back to the assistant, and
 * `runTool` and `runTextTool` report it as `bad_params`; any other error is reported as `failed`
 * with a fixed message.
 */
export class Problem extends Error {}

/** A string, or "" when absent. Anything else is a mistake worth telling the assistant about. */
export function text(source: Record<string, unknown>, name: string, max: number): string {
	const value = source[name];
	if (value === undefined || value === null) return "";
	if (typeof value !== "string") throw new Problem(`"${name}" must be text.`);
	if (value.length > max) throw new Problem(`"${name}" is too long.`);
	return value;
}

/**
 * The list of text at `name`, or an empty list when it is absent or null. Throws a `Problem` when
 * it is not a list of text or has more than `max` entries.
 */
export function strings(source: Record<string, unknown>, name: string, max: number): string[] {
	const value = source[name];
	if (value === undefined || value === null) return [];
	if (!Array.isArray(value) || value.some((item) => typeof item !== "string")) {
		throw new Problem(`"${name}" must be a list of text.`);
	}
	if (value.length > max) throw new Problem(`"${name}" has too many entries.`);
	return value as string[];
}

/**
 * The whole number (zero or more) at `name`, or `fallback` when it is absent or null. Throws a
 * `Problem` for anything else.
 */
export function whole(source: Record<string, unknown>, name: string, fallback: number): number {
	const value = source[name];
	if (value === undefined || value === null) return fallback;
	if (typeof value !== "number" || !Number.isInteger(value) || value < 0) {
		throw new Problem(`"${name}" must be a whole number, zero or more.`);
	}
	return value;
}

/**
 * Builds a card from one entry of an assistant's request; `where` names the entry in error
 * messages and `defaultFolder` is used when the entry has no folder. Throws a `Problem` when a
 * field has the wrong type or is too long, or when the card fails the same checks as any other
 * card.
 */
function cardFrom(input: unknown, where: string, defaultFolder: string) {
	if (!isObject(input)) throw new Problem(`${where} must be an object.`);
	const answers = strings(input, "answers", 100);
	if (answers.some((answer) => answer.length > 2000)) {
		throw new Problem(`${where}: an answer is too long.`);
	}
	const built = buildCardParts({
		front: text(input, "question", 2000),
		answers,
		deck: text(input, "folder", 1000) || defaultFolder,
		tags: strings(input, "labels", 50),
	});
	if ("issue" in built) throw new Problem(`${where}: ${ISSUES[built.issue]}.`);
	return built.card;
}

/** Null when the change may go ahead, or the outcome to give back when it may not. */
export async function confirmed(
	ask: Ask,
	change: Change,
	alwaysAllow: boolean,
): Promise<ToolOutcome | null> {
	if (alwaysAllow) return null;
	const verdict = await ask(change);
	if (verdict === "allow") return null;
	return verdict === "timeout"
		? fail(
				"timeout",
				`The user did not answer the confirmation in KanaType in time, so nothing was changed. ${REMIND}`,
			)
		: fail(
				"denied",
				"The user declined this change in KanaType, so nothing was changed. Do not retry it without asking the user first.",
			);
}

/**
 * Runs one card tool request and returns its outcome. Never throws: bad parameters give
 * `bad_params` and any other error gives `failed`. `add_cards`, `update_card` and `delete_cards`
 * go through `ask` first unless `alwaysAllow` is set, and nothing is changed when the learner does
 * not allow it. `update_card` gives `changed: false` without asking when the card would stay the
 * same.
 */
export async function runTool(
	library: CardLibrary,
	method: McpMethod,
	params: unknown,
	ask: Ask,
	alwaysAllow: boolean,
): Promise<ToolOutcome> {
	try {
		const input = params === undefined || params === null ? {} : params;
		if (!isObject(input)) throw new Problem("The parameters must be an object.");
		switch (method) {
			case "list_folders": {
				const folders = await library.decks();
				const cards = await library.count();
				return done({
					cards,
					folders: folders.map((folder) => ({
						folder: deckKey(folder.path),
						cards: folder.cards,
						total: folder.total,
					})),
				});
			}
			case "list_cards": {
				const folder = parseDeckName(text(input, "folder", 1000));
				const label = parseTags(text(input, "label", 100))[0];
				const requested = whole(input, "limit", 0);
				const limit = Math.min(MAX_LIST, requested === 0 ? DEFAULT_LIST : requested);
				const offset = whole(input, "offset", 0);
				const all = await library.list({
					deck: folder.length > 0 ? folder : undefined,
					tag: label,
				});
				const page = all.slice(offset, offset + limit);
				return done({
					total: all.length,
					offset,
					returned: page.length,
					cards: page.map(listed),
				});
			}
			case "add_cards": {
				const list = input.cards;
				if (!Array.isArray(list) || list.length === 0) {
					throw new Problem('"cards" must be a list with at least one card.');
				}
				if (list.length > MAX_BATCH) {
					throw new Problem(`Add at most ${MAX_BATCH} cards in one call.`);
				}
				const fallback = text(input, "folder", 1000);
				const cards = list.map((item, index) =>
					cardFrom(item, `Card ${index + 1}`, fallback),
				);
				const refused = await confirmed(
					ask,
					{
						kind: "add",
						total: cards.length,
						folders: [...new Set(cards.map((card) => deckKey(card.deck)))],
						sample: cards.slice(0, PREVIEW_CARDS).map((card) => ({
							question: card.front,
							answers: card.answers,
							folder: deckKey(card.deck),
							labels: card.tags,
						})),
					},
					alwaysAllow,
				);
				if (refused) return refused;
				const result = await library.addMany(cards);
				return done({
					added: result.added,
					alreadyThere: result.duplicates,
					notAddedLibraryFull: result.skipped,
				});
			}
			case "update_card": {
				const id = text(input, "id", 200);
				if (!id) throw new Problem('"id" is required (read it with list_cards).');
				const [current] = await library.getMany([id]);
				if (!current) return fail("not_found", "There is no card with that id.");
				const next = cardFrom(input, "The card", "");
				const after: CardView = {
					question: next.front,
					answers: next.answers,
					folder: deckKey(next.deck),
					labels: next.tags,
				};
				if (JSON.stringify(after) === JSON.stringify(view(current))) {
					return done({ changed: false });
				}
				const refused = await confirmed(
					ask,
					{ kind: "update", before: view(current), after },
					alwaysAllow,
				);
				if (refused) return refused;
				const saved = await library.update(id, {
					front: next.front,
					answers: next.answers,
					deck: next.deck,
					tags: next.tags,
				});
				return saved
					? done({ changed: true })
					: fail(
							"conflict",
							"Another card in that folder already has the same question and answers.",
						);
			}
			case "delete_cards": {
				const ids = [...new Set(strings(input, "ids", MAX_BATCH))];
				if (ids.length === 0) throw new Problem('"ids" must list at least one card id.');
				const byId = new Map((await library.getMany(ids)).map((card) => [card.id, card]));
				const found = ids.filter((id) => byId.has(id));
				const missing = ids.filter((id) => !byId.has(id));
				if (found.length === 0) return fail("not_found", "None of those ids is a card.");
				const refused = await confirmed(
					ask,
					{
						kind: "delete",
						total: found.length,
						sample: found
							.slice(0, PREVIEW_CARDS)
							.map((id) => view(byId.get(id) as CardRecord)),
					},
					alwaysAllow,
				);
				if (refused) return refused;
				const deleted = await library.removeMany(found);
				return done({ deleted, notFound: missing });
			}
		}
	} catch (error) {
		if (error instanceof Problem) return fail("bad_params", error.message);
		return fail("failed", "KanaType could not do that.");
	}
}
