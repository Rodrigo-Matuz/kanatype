/**
 * The prompt a learner copies to ask an AI for a text to type. It is only text: nothing is sent
 * anywhere by KanaType. The request comes first, then the length, then the rules for the
 * Japanese, then how to answer.
 */

export const TEXT_SIZES = [
	{ id: "short", characters: 100 },
	{ id: "medium", characters: 300 },
	{ id: "long", characters: 800 },
] as const;
export type TextSizeId = (typeof TEXT_SIZES)[number]["id"];

export function textSizeCharacters(id: TextSizeId): number {
	return TEXT_SIZES.find((size) => size.id === id)?.characters ?? 300;
}

export type TextPromptText = {
	/** Stands in for the request while it is empty. */
	emptyRequest: string;
	/** Says how long the text should be, with the number already in it. */
	length: string;
	/** The rules for the Japanese, one line each. */
	rules: readonly string[];
	output: string;
};

export function textPrompt(request: string, text: TextPromptText): string {
	return [
		request.trim() === "" ? text.emptyRequest : request.trim(),
		"",
		text.length,
		...text.rules.map((rule) => `- ${rule}`),
		"",
		text.output,
	].join("\n");
}
