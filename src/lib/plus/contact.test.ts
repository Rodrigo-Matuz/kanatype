import { expect, test } from "bun:test";
import { Glob } from "bun";
import { contactAddress, interestMessage, mailtoLink, PLUS_FEATURES } from "./contact";

const text = {
	subject: "KanaType Plus: I'm interested",
	hello: "Hello!",
	interested: "I'm interested in KanaType Plus.",
	ideasLabel: "Ideas I like:",
	more: "(More here.)",
	thanks: "Thanks!",
};

test("the address is put together on request and is a plain address", () => {
	const address = contactAddress();
	expect(address).toMatch(/^[a-z]+@[a-z]+\.[a-z]+$/);
	expect(address.startsWith("kanatype@")).toBe(true);
});

test("the finished address is not written anywhere in the repository's files", async () => {
	// Built here from pieces for the same reason: this file must not contain it either.
	const whole = contactAddress();
	const domain = whole.slice(whole.indexOf("@"));
	const roots = [
		"src",
		"docs",
		"scripts",
		"src-tauri/src",
		"README.md",
		"RELEASE.md",
		"package.json",
	];
	const hits: string[] = [];
	for (const root of roots) {
		const files = root.includes(".")
			? [root]
			: [...new Glob(`${root}/**/*.{ts,tsx,json,md,rs,css,html,toml}`).scanSync(".")];
		for (const file of files) {
			const content = await Bun.file(file)
				.text()
				.catch(() => "");
			if (content.includes(whole) || content.includes(domain)) hits.push(file);
		}
	}
	expect(hits).toEqual([]);
});

test("the message has a greeting, the chosen ideas as a list, room for more, and thanks", () => {
	const none = interestMessage({ ...text, ideas: [] });
	expect(none.subject).toBe("KanaType Plus: I'm interested");
	expect(none.body).toBe("Hello!\n\nI'm interested in KanaType Plus.\n\n(More here.)\n\nThanks!");
	const some = interestMessage({ ...text, ideas: ["Sync", "An AI coach"] });
	expect(some.body).toBe(
		"Hello!\n\nI'm interested in KanaType Plus.\n\nIdeas I like:\n- Sync\n- An AI coach\n\n(More here.)\n\nThanks!",
	);
});

test("the mailto link carries the subject and body, encoded, with mail-style line breaks", () => {
	const link = mailtoLink("a@b.c", "Hi & bye", "Line 1\nLine 2 ?=#&");
	expect(link.startsWith("mailto:a@b.c?subject=")).toBe(true);
	const query = new URLSearchParams(link.slice(link.indexOf("?") + 1));
	expect(query.get("subject")).toBe("Hi & bye");
	expect(query.get("body")).toBe("Line 1\r\nLine 2 ?=#&");
	// Japanese survives.
	const ja = new URLSearchParams(mailtoLink("a@b.c", "件名", "犬").split("?")[1]);
	expect(ja.get("subject")).toBe("件名");
	expect(ja.get("body")).toBe("犬");
});

test("every idea has a title and a text in both languages", async () => {
	for (const code of ["en", "pt-BR"]) {
		const catalog = (await Bun.file(`src/i18n/locales/${code}.json`).json()) as Record<
			string,
			string
		>;
		for (const feature of PLUS_FEATURES) {
			expect(catalog[`plus.feature.${feature}.title`]?.length).toBeGreaterThan(3);
			expect(catalog[`plus.feature.${feature}.text`]?.length).toBeGreaterThan(10);
		}
	}
});
