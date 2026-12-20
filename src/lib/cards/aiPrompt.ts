/**
 * The prompt a learner copies to ask an AI for cards. It is only text: nothing is sent anywhere
 * by KanaType. The request comes first, then the file format (the same rules as the help), then
 * how to answer.
 */
export type CardsPromptText = {
	/** Stands in for the request while it is empty. */
	emptyRequest: string;
	intro: string;
	/** The format rules, one line each (the help's own sentences). */
	rules: readonly string[];
	exampleLabel: string;
	example: string;
	output: string;
};

/**
 * Builds the prompt: the request (trimmed, or `emptyRequest` while it is blank), the format rules
 * as a list, the example inside a code fence, then how to answer. Lines are joined with `\n`.
 */
export function cardsPrompt(request: string, text: CardsPromptText): string {
	return [
		request.trim() === "" ? text.emptyRequest : request.trim(),
		"",
		text.intro,
		...text.rules.map((rule) => `- ${rule}`),
		"",
		text.exampleLabel,
		"```",
		text.example,
		"```",
		"",
		text.output,
	].join("\n");
}
