import { prepareText, type TextLibrary, type TextSummary } from "@/lib/textTyping/library";
import { graphemes } from "@/lib/textTyping/segment";
import {
	type Ask,
	confirmed,
	done,
	fail,
	isObject,
	Problem,
	type ToolOutcome,
	text,
	whole,
} from "./tools";

/**
 * What an AI assistant can do with the learner's texts (the texts they type in the Text page):
 * see the list, read one, and add one. The learner sees an added text before it is saved, unless
 * they chose "Always allow". When a text was last practised, and every typing run, stay private.
 */
export const TEXT_METHODS = ["list_texts", "get_text", "add_text"] as const;
export type TextMethod = (typeof TEXT_METHODS)[number];

/** How much of a text one `get_text` call returns, in characters as the learner counts them. */
export const DEFAULT_READ = 20_000;
export const MAX_READ = 100_000;
/** How much of an added text the confirmation spells out. */
export const PREVIEW_CHARS = 300;

const listed = (summary: TextSummary) => ({
	id: summary.id,
	title: summary.title,
	characters: summary.graphemes,
});

export async function runTextTool(
	library: TextLibrary,
	method: TextMethod,
	params: unknown,
	ask: Ask,
	alwaysAllow: boolean,
): Promise<ToolOutcome> {
	try {
		const input = params === undefined || params === null ? {} : params;
		if (!isObject(input)) throw new Problem("The parameters must be an object.");
		switch (method) {
			case "list_texts": {
				const all = await library.list();
				return done({ total: all.length, texts: all.map(listed) });
			}
			case "get_text": {
				const id = text(input, "id", 200);
				if (!id) throw new Problem('"id" is required (read it with list_texts).');
				const requested = whole(input, "limit", 0);
				const limit = Math.min(MAX_READ, requested === 0 ? DEFAULT_READ : requested);
				const offset = whole(input, "offset", 0);
				const record = await library.get(id);
				if (!record) return fail("not_found", "There is no text with that id.");
				const parts = graphemes(record.content);
				const end = Math.min(parts.length, offset + limit);
				const page = parts.slice(offset, end).join("");
				return done({
					id: record.id,
					title: record.title,
					characters: parts.length,
					offset,
					returned: Math.max(0, end - offset),
					nextOffset: end < parts.length ? end : null,
					content: page,
				});
			}
			case "add_text": {
				const prepared = prepareText({
					content: text(input, "content", 4_000_000),
					title: text(input, "title", 1000),
					source: "mcp",
				});
				if (!prepared.ok) {
					throw new Problem(
						prepared.reason === "blank"
							? '"content" is empty.'
							: "The text is too large (at most 2 MB).",
					);
				}
				const parts = graphemes(prepared.content);
				const refused = await confirmed(
					ask,
					{
						kind: "add_text",
						text: {
							title: prepared.title,
							characters: parts.length,
							preview: parts.slice(0, PREVIEW_CHARS).join(""),
							cut: parts.length > PREVIEW_CHARS,
						},
					},
					alwaysAllow,
				);
				if (refused) return refused;
				const result = await library.add({
					content: prepared.content,
					title: prepared.title,
					source: "mcp",
				});
				if (!result.ok) {
					return fail(
						"conflict",
						"KanaType's text library is full, so the text was not added.",
					);
				}
				return done({
					added: !result.duplicate,
					alreadyThere: result.duplicate,
					id: result.text.id,
					title: result.text.title,
					characters: result.text.graphemes,
				});
			}
		}
	} catch (error) {
		if (error instanceof Problem) return fail("bad_params", error.message);
		return fail("failed", "KanaType could not do that.");
	}
}
