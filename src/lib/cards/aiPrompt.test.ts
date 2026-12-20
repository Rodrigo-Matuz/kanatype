import { expect, test } from "bun:test";
import en from "@/i18n/locales/en.json";
import { cardsPrompt } from "./aiPrompt";
import { FORMAT_EXAMPLE, FORMAT_RULE_KEYS } from "./formatHelp";
import { parseCardText } from "./parse";

const text = {
	emptyRequest: "(Describe the cards.)",
	intro: "Make cards in this format:",
	rules: ["Rule one", "Rule two"],
	exampleLabel: "Example:",
	example: "犬::dog",
	output: "Reply with only the cards.",
};

test("the request comes first, then the rules, then a fenced example, then how to answer", () => {
	expect(cardsPrompt("  Ten words from the poem 'Spring'  ", text)).toBe(
		[
			"Ten words from the poem 'Spring'",
			"",
			"Make cards in this format:",
			"- Rule one",
			"- Rule two",
			"",
			"Example:",
			"```",
			"犬::dog",
			"```",
			"",
			"Reply with only the cards.",
		].join("\n"),
	);
});

test("an empty request leaves a line to fill instead of nothing", () => {
	expect(cardsPrompt("   ", text).startsWith("(Describe the cards.)\n\nMake cards")).toBe(true);
});

test("the help and the prompt read the same rules, and every rule exists in English", () => {
	for (const key of FORMAT_RULE_KEYS) expect(typeof en[key]).toBe("string");
	expect(FORMAT_RULE_KEYS.length).toBe(8);
});

test("the example in the prompt is itself a valid card file", () => {
	const parsed = parseCardText(FORMAT_EXAMPLE);
	expect(parsed.issues).toEqual([]);
	expect(parsed.cards.length).toBe(4);
});
