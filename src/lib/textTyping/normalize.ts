/**
 * Cleans text so it can be typed: what you see is what you can produce with a keyboard.
 * - NFC, so a letter and its combining accent compare equal to the single-character form;
 * - line breaks become `\n`, tabs become one space (a tab can't be typed in the answer field);
 * - invisible characters that can't be typed (byte order mark, zero-width space) and control
 *   characters are dropped. The zero-width joiner stays: it holds emoji sequences together;
 * - trailing spaces on a line are dropped, three or more line breaks become a blank line, and
 *   the text is trimmed of blank lines at both ends.
 * Full-width characters and Japanese punctuation are kept as they are.
 */
export function normalizeText(input: string): string {
	const text = input
		.normalize("NFC")
		.replace(/\r\n?|[\u2028\u2029\u0085]/g, "\n")
		.replace(/\t/g, " ")
		.replace(/[\uFEFF\u200B]/g, "")
		// biome-ignore lint/suspicious/noControlCharactersInRegex: removing control characters is the point
		.replace(/[\u0000-\u0009\u000B-\u001F\u007F-\u009F]/g, "")
		.replace(/ +$/gm, "")
		.replace(/\n{3,}/g, "\n\n")
		.replace(/^\n+|\n+$/g, "");
	return text.trim() === "" ? "" : text;
}

/** What a typed answer is compared as: the same cleaning of line breaks and form, nothing dropped. */
export function normalizeTyped(input: string): string {
	return input.normalize("NFC").replace(/\r\n?/g, "\n");
}
