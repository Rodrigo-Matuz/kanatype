import { expect, test } from "bun:test";
import { CONTACT_TOPICS, contactMessage, systemKind } from "./message";

const base = {
	subject: "KanaType: a question",
	hello: "Hello!",
	about: "I have a question about KanaType.",
	message: "",
	placeholder: "(Write your message here.)",
	thanks: "Thanks!",
};

test("an empty message leaves a gap to fill; a written one replaces it", () => {
	expect(contactMessage(base).body).toBe(
		"Hello!\n\nI have a question about KanaType.\n\n(Write your message here.)\n\nThanks!",
	);
	expect(contactMessage({ ...base, message: "  How do I export?\n" }).body).toBe(
		"Hello!\n\nI have a question about KanaType.\n\nHow do I export?\n\nThanks!",
	);
});

test("the language and the offer to help come after what the email is about", () => {
	const { body } = contactMessage({
		...base,
		language: { line: "Language: Español", help: "I could help translate it." },
	});
	expect(body).toContain(
		"about KanaType.\n\nLanguage: Español\nI could help translate it.\n\n(Write",
	);
	const alone = contactMessage({ ...base, language: { line: "Language: Español" } }).body;
	expect(alone).toContain("Language: Español\n\n(Write");
});

test("version and system are added only when asked for, before the thanks", () => {
	expect(contactMessage(base).body).not.toContain("Version");
	const { body } = contactMessage({
		...base,
		details: { heading: "About my app:", lines: ["Version: 2.1.0", "System: Android"] },
	});
	expect(body.endsWith("About my app:\nVersion: 2.1.0\nSystem: Android\n\nThanks!")).toBe(true);
});

test("the topics are the four the window offers", () => {
	expect([...CONTACT_TOPICS]).toEqual(["question", "problem", "compliment", "language"]);
});

test("the system is only a kind: Android, Windows, Linux, macOS or the web", () => {
	const ua = (s: string) => ({ tauri: true, userAgent: s });
	expect(systemKind(ua("Mozilla/5.0 (Linux; Android 14)"))).toBe("android");
	expect(systemKind(ua("Mozilla/5.0 (Windows NT 10.0; Win64; x64)"))).toBe("windows");
	expect(systemKind(ua("Mozilla/5.0 (X11; Linux x86_64)"))).toBe("linux");
	expect(systemKind(ua("Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0)"))).toBe("mac");
	expect(systemKind({ tauri: false, userAgent: "Mozilla/5.0 (Windows NT 10.0)" })).toBe("web");
});
