import { expect, test } from "bun:test";
import {
	buildPresence,
	limitBytes,
	type PresenceActivity,
	type PresenceOptions,
	REPOSITORY_URL,
	TEXT_LIMIT_BYTES,
} from "./payload";

const options: PresenceOptions = { showMode: true, showStreak: true, startedAt: 1_700_000_000_000 };
const practice = (
	over: Partial<Extract<PresenceActivity, { kind: "practice" }>> = {},
): PresenceActivity => ({
	kind: "practice",
	scripts: ["hiragana"],
	kanaMode: "mixed",
	format: "type",
	streak: 0,
	...over,
});

test("typing kana shows the mode, the script and the start time", () => {
	expect(buildPresence(practice(), options)).toEqual({
		details: "Practising kana · Typing",
		state: "Hiragana",
		largeImage: "mode_typing",
		largeText: "Typing",
		smallImage: "logo",
		smallText: "KanaType",
		startMs: 1_700_000_000_000,
		button: { label: "View on GitHub", url: REPOSITORY_URL },
	});
});

test("choice, pairs, kanji and text each get their own wording and icon", () => {
	const choice = buildPresence(practice({ format: "choice-9" }), options);
	expect([choice.details, choice.largeImage]).toEqual([
		"Practising kana · Multiple choice",
		"mode_choice",
	]);
	const pairs = buildPresence(
		practice({ scripts: ["hiragana", "katakana"], kanaMode: "paired" }),
		options,
	);
	expect([pairs.details, pairs.state, pairs.largeImage]).toEqual([
		"Practising kana pairs · Typing",
		"Hiragana, Katakana",
		"mode_pairs",
	]);
	// Paired only counts with both kana scripts on.
	expect(buildPresence(practice({ kanaMode: "paired" }), options).details).toBe(
		"Practising kana · Typing",
	);
	expect(buildPresence(practice({ scripts: ["kanji"] }), options).details).toBe(
		"Practising kanji · Typing",
	);
	expect(buildPresence(practice({ scripts: ["kanji", "hiragana"] }), options).state).toBe(
		"Hiragana, Kanji",
	);
	const text = buildPresence({ kind: "text" }, options);
	expect([text.details, text.largeImage]).toEqual(["Typing a custom text", "mode_text"]);
	const cards = buildPresence({ kind: "cards" }, options);
	expect([cards.details, cards.largeImage, cards.smallImage]).toEqual([
		"Studying custom cards",
		"mode_cards",
		"logo",
	]);
	const idle = buildPresence({ kind: "idle" }, options);
	expect([idle.details, idle.largeImage, idle.smallImage]).toEqual([
		"Using KanaType",
		"logo",
		undefined,
	]);
});

test("the streak appears only when allowed and at 2 or more", () => {
	expect(buildPresence(practice({ streak: 12 }), options).state).toBe("Hiragana · 12 in a row");
	expect(buildPresence(practice({ streak: 1 }), options).state).toBe("Hiragana");
	expect(buildPresence(practice({ streak: 12 }), { ...options, showStreak: false }).state).toBe(
		"Hiragana",
	);
});

test("with the mode hidden only a generic line is shown, and no icon naming the mode", () => {
	const hidden = buildPresence(practice({ streak: 5, format: "choice-4" }), {
		...options,
		showMode: false,
		showStreak: false,
	});
	expect(hidden.details).toBe("Practising Japanese");
	expect(hidden.state).toBeUndefined();
	expect(hidden.largeImage).toBe("logo");
	expect(hidden.smallImage).toBeUndefined();
	expect(buildPresence({ kind: "text" }, { ...options, showMode: false }).details).toBe(
		"Practising Japanese",
	);
	expect(buildPresence({ kind: "cards" }, { ...options, showMode: false }).details).toBe(
		"Practising Japanese",
	);
	// The streak alone can still be allowed.
	expect(buildPresence(practice({ streak: 5 }), { ...options, showMode: false }).state).toBe(
		"5 in a row",
	);
});

test("nothing outside the allow-list can reach the payload", () => {
	const leaky = {
		...practice({ streak: 3 }),
		prompt: "SECRET-PROMPT",
		answer: "SECRET-ANSWER",
		accuracy: 0.123,
		language: "pt-BR",
		textTitle: "SECRET-TITLE",
	} as unknown as PresenceActivity;
	for (const showMode of [true, false]) {
		const json = JSON.stringify(buildPresence(leaky, { ...options, showMode }));
		for (const secret of ["SECRET", "0.123", "pt-BR"]) expect(json).not.toContain(secret);
	}
	const text = JSON.stringify(
		buildPresence(
			{
				kind: "text",
				title: "SECRET-TITLE",
				content: "SECRET-BODY",
			} as unknown as PresenceActivity,
			options,
		),
	);
	expect(text).not.toContain("SECRET");
	const cards = JSON.stringify(
		buildPresence(
			{
				kind: "cards",
				front: "SECRET-FRONT",
				answer: "SECRET-BACK",
				deck: "SECRET-DECK",
			} as unknown as PresenceActivity,
			options,
		),
	);
	expect(cards).not.toContain("SECRET");
});

test("limits: every field fits Discord's, and cutting never splits a character", () => {
	const payload = buildPresence(practice({ streak: 999_999 }), options);
	for (const text of [payload.details, payload.state ?? ""])
		expect(new TextEncoder().encode(text).length).toBeLessThanOrEqual(TEXT_LIMIT_BYTES);
	for (const key of [payload.largeImage, payload.smallImage ?? ""])
		expect(key.length).toBeLessThanOrEqual(32);
	expect(payload.button.label.length).toBeLessThanOrEqual(32);
	expect(payload.button.url.startsWith("https://")).toBe(true);
	expect(payload.button.url.length).toBeLessThanOrEqual(512);
	const cut = limitBytes("あ".repeat(60));
	expect(new TextEncoder().encode(cut).length).toBe(126);
	expect(cut).toBe("あ".repeat(42));
	expect(limitBytes("short")).toBe("short");
});
