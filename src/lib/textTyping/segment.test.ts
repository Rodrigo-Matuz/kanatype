import { expect, test } from "bun:test";
import { graphemes, segmentFallback } from "./segment";

test("Japanese text is one character each, with voicing marks inside the kana", () => {
	expect(graphemes("日本語のかな")).toEqual(["日", "本", "語", "の", "か", "な"]);
	expect(graphemes("が")).toEqual(["が"]);
	expect(graphemes("か\u3099")).toEqual(["か\u3099"]);
});

test("combining marks, emoji sequences and flags are one character", () => {
	expect(graphemes("e\u0301x")).toEqual(["e\u0301", "x"]);
	expect(graphemes("👨\u200D👩\u200D👧!")).toEqual(["👨\u200D👩\u200D👧", "!"]);
	expect(graphemes("🇧🇷🇯🇵")).toEqual(["🇧🇷", "🇯🇵"]);
	expect(graphemes("👍🏽")).toEqual(["👍🏽"]);
	expect(graphemes("\u2764\uFE0F")).toEqual(["\u2764\uFE0F"]);
});

test("line breaks, spaces and nothing", () => {
	expect(graphemes("a\nb")).toEqual(["a", "\n", "b"]);
	expect(graphemes("")).toEqual([]);
	expect(graphemes("\r\n")).toEqual(["\r\n"]);
});

test("without Intl.Segmenter the fallback gives the same answer for the same cases", () => {
	for (const text of [
		"日本語のかな",
		"e\u0301x",
		"👨\u200D👩\u200D👧!",
		"🇧🇷🇯🇵",
		"👍🏽",
		"\u2764\uFE0F",
		"a\nb",
		"か\u3099",
	]) {
		expect(segmentFallback(text)).toEqual(graphemes(text));
	}
});

test("a lone combining mark or joiner at the start does not crash", () => {
	expect(segmentFallback("\u0301a")).toEqual(["\u0301", "a"]);
	expect(segmentFallback("\u200D")).toEqual(["\u200D"]);
});
