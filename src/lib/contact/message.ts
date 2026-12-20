/**
 * The "Contact me" email. KanaType never sends it: it opens the learner's own mail app (or gives
 * them text to copy), and they read it, change it and press send themselves. The address and the
 * link come from `@/lib/plus/contact`.
 */

export const CONTACT_TOPICS = ["question", "problem", "compliment", "language"] as const;
/**
 * Why the learner is writing, as chosen in the contact window; `CONTACT_TOPICS` lists the values.
 */
export type ContactTopic = (typeof CONTACT_TOPICS)[number];

/**
 * The already-translated pieces of the email that `contactMessage` joins into a subject and body.
 * `language` and `details` are left out of the body when absent.
 */
export type ContactText = {
	subject: string;
	hello: string;
	/** One sentence that says what the email is about. */
	about: string;
	/** Only for the language topic: the language asked for, and whether the learner can help. */
	language?: { line: string; help?: string };
	/** What the learner typed; when blank, `placeholder` stands in so the mail app has a gap to fill. */
	message: string;
	placeholder: string;
	/** Present only when the learner chose to add the version and system. */
	details?: { heading: string; lines: readonly string[] };
	thanks: string;
};

/** The subject and body: parts separated by blank lines, the details last before the thanks. */
export function contactMessage(text: ContactText): { subject: string; body: string } {
	const parts = [text.hello, text.about];
	if (text.language) {
		parts.push(
			[text.language.line, ...(text.language.help ? [text.language.help] : [])].join("\n"),
		);
	}
	parts.push(text.message.trim() === "" ? text.placeholder : text.message.trim());
	if (text.details) parts.push([text.details.heading, ...text.details.lines].join("\n"));
	parts.push(text.thanks);
	return { subject: text.subject, body: parts.join("\n\n") };
}

/**
 * The coarse kind of system `systemKind` reports. "web" also stands for a system it does not
 * recognise.
 */
export type SystemKind = "android" | "windows" | "linux" | "mac" | "web";

/** The kind of system, nothing finer: the app, not a browser, is what the learner is writing about. */
export function systemKind(env: { tauri: boolean; userAgent: string }): SystemKind {
	if (!env.tauri) return "web";
	if (/Android/i.test(env.userAgent)) return "android";
	if (/Windows/i.test(env.userAgent)) return "windows";
	if (/Mac OS X|Macintosh/i.test(env.userAgent)) return "mac";
	if (/Linux|X11/i.test(env.userAgent)) return "linux";
	return "web";
}
