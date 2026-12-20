/**
 * The "I'm interested in KanaType Plus" email. The app never sends it: it opens the learner's own
 * mail app (or hands them text to copy), and they read it and press send themselves.
 *
 * The address is put together only when it is needed, from separate pieces, so the finished
 * address is not a string anyone can find in the source, the build or the page. A test keeps it
 * out of the repository's files.
 */
const PARTS = ["kanatype", "matuz", "me"] as const;

/** The address of the interest email, joined from `PARTS`. */
export function contactAddress(): string {
	const [name, domain, ending] = PARTS;
	return `${name}@${domain}.${ending}`;
}

/** The ideas listed on the Plus page, in order. Each has `plus.feature.<id>.title` and `.text`. */
export const PLUS_FEATURES = [
	"sync",
	"dashboard",
	"history",
	"coach",
	"benchmarks",
	"packs",
	"tutor",
	"language",
] as const;
/**
 * One of the planned KanaType Plus ideas a learner can tick in the interest message;
 * `PLUS_FEATURES` lists them.
 */
export type PlusFeature = (typeof PLUS_FEATURES)[number];

/**
 * The already-translated pieces of the interest email that `interestMessage` joins. `ideasLabel`
 * and `ideas` are left out of the body when no idea was chosen.
 */
export type InterestText = {
	subject: string;
	hello: string;
	interested: string;
	/** Introduces the chosen ideas; used only when some were chosen. */
	ideasLabel: string;
	ideas: readonly string[];
	more: string;
	thanks: string;
};

/** The subject and body, with blank lines between parts and the ideas as a list. */
export function interestMessage(text: InterestText): { subject: string; body: string } {
	const parts = [text.hello, text.interested];
	if (text.ideas.length > 0) {
		parts.push([text.ideasLabel, ...text.ideas.map((idea) => `- ${idea}`)].join("\n"));
	}
	parts.push(text.more, text.thanks);
	return { subject: text.subject, body: parts.join("\n\n") };
}

/** A `mailto:` link. Mail apps expect CRLF line breaks in the body. */
export function mailtoLink(address: string, subject: string, body: string): string {
	const encode = (value: string) => encodeURIComponent(value.replace(/\r?\n/g, "\r\n"));
	return `mailto:${address}?subject=${encode(subject)}&body=${encode(body)}`;
}
