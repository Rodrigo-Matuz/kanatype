import { expect, test } from "bun:test";
import { parseInline, parseNotes } from "./markdown";

test("inline bold, italic and code; links keep only their text", () => {
	expect(parseInline("**New** *mode* with `code` and [docs](https://x.y)")).toEqual([
		{ kind: "bold", text: "New" },
		{ kind: "text", text: " " },
		{ kind: "italic", text: "mode" },
		{ kind: "text", text: " with " },
		{ kind: "code", text: "code" },
		{ kind: "text", text: " and docs" },
	]);
	expect(parseInline("2 * 3 * 4")).toEqual([{ kind: "text", text: "2 * 3 * 4" }]);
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
	const blocks = parseNotes(await Bun.file("RELEASE.md").text());
	expect(blocks.filter((block) => block.kind === "heading").length).toBeGreaterThan(0);
	expect(blocks.some((block) => block.kind === "list")).toBe(true);
});
