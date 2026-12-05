import { expect, test } from "bun:test";
import { parseInline, parseNotes } from "./markdown";

test("inline bold, italic, code and https links", () => {
	expect(parseInline("**New** *mode* with `code` and [docs](https://x.y/a?b=1).")).toEqual([
		{ kind: "bold", text: "New" },
		{ kind: "text", text: " " },
		{ kind: "italic", text: "mode" },
		{ kind: "text", text: " with " },
		{ kind: "code", text: "code" },
		{ kind: "text", text: " and " },
		{ kind: "link", text: "docs", href: "https://x.y/a?b=1" },
		{ kind: "text", text: "." },
	]);
	expect(parseInline("2 * 3 * 4")).toEqual([{ kind: "text", text: "2 * 3 * 4" }]);
});

test("only https links become links; others and images keep their text", () => {
	for (const target of [
		"http://x.y",
		"javascript:alert(1)",
		"data:text/html,hi",
		"file:///etc/passwd",
		"/relative",
		"",
	]) {
		expect(parseInline(`see [here](${target}) now`)).toEqual([
			{ kind: "text", text: "see here now" },
		]);
	}
	expect(parseInline("![logo](https://x.y/a.png)")).toEqual([{ kind: "text", text: "logo" }]);
	expect(parseInline("**[bold](ftp://x)**")).toEqual([{ kind: "bold", text: "bold" }]);
	expect(parseInline("[Kanji](https://en.wikipedia.org/wiki/Kanji_(script))")).toEqual([
		{ kind: "link", text: "Kanji", href: "https://en.wikipedia.org/wiki/Kanji_(script)" },
	]);
});

test("headings, lists and paragraphs; HTML stays text", () => {
	const notes =
		"# 1.4.0\n\n## New\n\n- **A** thing\n- Another\n  continued\n\nA <b>paragraph</b>\nline.\n\n## Fixes\n* Fixed";
	expect(parseNotes(notes)).toEqual([
		{ kind: "heading", level: 1, content: [{ kind: "text", text: "1.4.0" }] },
		{ kind: "heading", level: 2, content: [{ kind: "text", text: "New" }] },
		{
			kind: "list",
			items: [
				[
					{ kind: "bold", text: "A" },
					{ kind: "text", text: " thing" },
				],
				[
					{ kind: "text", text: "Another" },
					{ kind: "text", text: " continued" },
				],
			],
		},
		{ kind: "paragraph", content: [{ kind: "text", text: "A <b>paragraph</b> line." }] },
		{ kind: "heading", level: 2, content: [{ kind: "text", text: "Fixes" }] },
		{ kind: "list", items: [[{ kind: "text", text: "Fixed" }]] },
	]);
});

test("the repository's RELEASE.md parses into sections and items", async () => {
	const markdown = await Bun.file("RELEASE.md").text();
	const blocks = parseNotes(markdown);
	expect(blocks.filter((block) => block.kind === "heading").length).toBeGreaterThan(0);
	// Between a release and the next change the sections are empty.
	const hasItems = /^\s*[-*] \S/m.test(markdown);
	expect(blocks.some((block) => block.kind === "list")).toBe(hasItems);
});
