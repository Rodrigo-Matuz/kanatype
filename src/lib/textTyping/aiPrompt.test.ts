import { expect, test } from "bun:test";
import { textPrompt, textSizeCharacters } from "./aiPrompt";

const text = {
	emptyRequest: "(Describe the text.)",
	length: "About 300 Japanese characters.",
	rules: ["Only Japanese", "Plain text"],
	output: "Reply with only the text.",
};

test("the request comes first, then the length, the rules and how to answer", () => {
	expect(textPrompt("  A cat at a station  ", text)).toBe(
		[
			"A cat at a station",
			"",
			"About 300 Japanese characters.",
			"- Only Japanese",
			"- Plain text",
			"",
			"Reply with only the text.",
		].join("\n"),
	);
});

test("an empty request leaves a line to fill", () => {
	expect(textPrompt("", text).startsWith("(Describe the text.)\n\nAbout 300")).toBe(true);
});

test("the three sizes grow, and an unknown one falls back to medium", () => {
	expect(textSizeCharacters("short")).toBeLessThan(textSizeCharacters("medium"));
	expect(textSizeCharacters("medium")).toBeLessThan(textSizeCharacters("long"));
	expect(textSizeCharacters("nope" as "short")).toBe(300);
});
