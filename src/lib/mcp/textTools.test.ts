import { expect, test } from "bun:test";
import { createMemoryLibrary, MAX_TEXTS, type TextLibrary } from "@/lib/textTyping/library";
import {
	EDIT_CHARS,
	MAX_READ,
	MAX_REPLACEMENTS,
	PREVIEW_CHARS,
	runTextTool,
	SHOWN_DELETIONS,
	SHOWN_EDITS,
	type TextMethod,
} from "./textTools";
import type { Change, ToolOutcome, Verdict } from "./tools";

async function call(
	library: TextLibrary,
	method: TextMethod,
	params: unknown,
	verdict: Verdict = "allow",
	alwaysAllow = false,
) {
	const asked: Change[] = [];
	const outcome = await runTextTool(
		library,
		method,
		params,
		async (change) => {
			asked.push(change);
			return verdict;
		},
		alwaysAllow,
	);
	return { outcome, asked };
}

const result = (outcome: ToolOutcome) => {
	if (!outcome.ok) throw new Error(`${outcome.error.code}: ${outcome.error.message}`);
	return outcome.result as Record<string, unknown>;
};
const code = (outcome: ToolOutcome) => (outcome.ok ? "ok" : outcome.error.code);

async function seed(library: TextLibrary) {
	const a = await library.add({
		content: "桜が咲いた。\n春です。",
		title: "Spring",
		source: "paste",
	});
	await library.markPracticed(a.ok ? a.text.id : "", 5);
	await library.add({ content: "犬が走る", source: "file", fileName: "dog.txt" });
	return a.ok ? a.text.id : "";
}

test("listing shows id, title and length only, never when it was practised", async () => {
	const library = createMemoryLibrary();
	await seed(library);
	const { outcome, asked } = await call(library, "list_texts", {});
	const body = result(outcome) as { total: number; texts: Record<string, unknown>[] };
	expect(body.total).toBe(2);
	expect(body.texts.map((t) => Object.keys(t).sort())).toEqual([
		["characters", "id", "title"],
		["characters", "id", "title"],
	]);
	expect(body.texts.map((t) => t.title).sort()).toEqual(["Spring", "dog"]);
	expect(asked).toEqual([]);
	expect(JSON.stringify(outcome)).not.toContain("lastPracticedAt");
});

test("reading a text returns its content, in parts for a long one", async () => {
	const library = createMemoryLibrary();
	const id = await seed(library);
	const whole = result((await call(library, "get_text", { id })).outcome);
	expect(whole).toMatchObject({
		title: "Spring",
		content: "桜が咲いた。\n春です。",
		nextOffset: null,
	});
	expect(Object.keys(whole).sort()).toEqual([
		"characters",
		"content",
		"id",
		"nextOffset",
		"offset",
		"returned",
		"title",
	]);
	const first = result((await call(library, "get_text", { id, limit: 4 })).outcome);
	expect(first).toMatchObject({ content: "桜が咲い", returned: 4, nextOffset: 4 });
	const rest = result((await call(library, "get_text", { id, offset: 4, limit: 100 })).outcome);
	expect(rest).toMatchObject({ content: "た。\n春です。", nextOffset: null });
	// Past the end is empty, not an error.
	expect(result((await call(library, "get_text", { id, offset: 999 })).outcome)).toMatchObject({
		returned: 0,
		content: "",
		nextOffset: null,
	});
	// A huge limit is cut down.
	const big = await library.add({
		content: "あ".repeat(MAX_READ + 50),
		source: "paste",
		title: "big",
	});
	const bigId = big.ok ? big.text.id : "";
	const page = result(
		(await call(library, "get_text", { id: bigId, limit: 10_000_000 })).outcome,
	);
	expect(page.returned).toBe(MAX_READ);
	expect(page.nextOffset).toBe(MAX_READ);
});

test("reading needs a real id and a sensible number", async () => {
	const library = createMemoryLibrary();
	expect(code((await call(library, "get_text", {})).outcome)).toBe("bad_params");
	expect(code((await call(library, "get_text", { id: "nope" })).outcome)).toBe("not_found");
	expect(code((await call(library, "get_text", { id: "x", offset: -1 })).outcome)).toBe(
		"bad_params",
	);
	expect(code((await call(library, "get_text", { id: 5 })).outcome)).toBe("bad_params");
});

test("adding asks first, shows the title and the start of the text, then saves it as from an assistant", async () => {
	const library = createMemoryLibrary();
	const long = `${"あ".repeat(PREVIEW_CHARS + 20)}`;
	const { outcome, asked } = await call(library, "add_text", {
		content: long,
		title: "Long one",
	});
	expect(asked).toEqual([
		{
			kind: "add_text",
			text: {
				title: "Long one",
				characters: PREVIEW_CHARS + 20,
				preview: "あ".repeat(PREVIEW_CHARS),
				cut: true,
			},
		},
	]);
	expect(result(outcome)).toMatchObject({ added: true, alreadyThere: false, title: "Long one" });
	const [saved] = await library.list();
	expect(saved.source).toBe("mcp");
	// The same text again is recognised, not doubled.
	const again = await call(library, "add_text", { content: long });
	expect(result(again.outcome)).toMatchObject({ added: false, alreadyThere: true });
	expect(await library.list()).toHaveLength(1);
	// A short text is shown whole, with a title from its first line when none is given.
	const short = await call(library, "add_text", { content: "犬が走る  \n" });
	expect(short.asked[0]).toMatchObject({
		text: { title: "犬が走る", preview: "犬が走る", cut: false },
	});
});

test("a declined or unanswered add changes nothing and tells the assistant what to do", async () => {
	const library = createMemoryLibrary();
	const denied = await call(library, "add_text", { content: "犬" }, "deny");
	expect(code(denied.outcome)).toBe("denied");
	expect(JSON.stringify(denied.outcome)).toContain("Do not retry");
	const late = await call(library, "add_text", { content: "犬" }, "timeout");
	expect(code(late.outcome)).toBe("timeout");
	expect(JSON.stringify(late.outcome)).toContain("Always allow");
	expect(await library.list()).toHaveLength(0);
});

test("Always allow skips the question", async () => {
	const library = createMemoryLibrary();
	const { outcome, asked } = await call(library, "add_text", { content: "犬" }, "deny", true);
	expect(asked).toEqual([]);
	expect(result(outcome).added).toBe(true);
});

test("a blank, huge, odd or too-many text is refused before the user is bothered", async () => {
	const library = createMemoryLibrary();
	for (const params of [
		{},
		{ content: "   \n " },
		{ content: 5 },
		{ content: "犬", title: 3 },
		{ content: "あ".repeat(800_000) },
	]) {
		const { outcome, asked } = await call(library, "add_text", params);
		expect(code(outcome)).toBe("bad_params");
		expect(asked).toEqual([]);
	}
	const full = createMemoryLibrary();
	for (let i = 0; i < MAX_TEXTS; i++) await full.add({ content: `text ${i}`, source: "paste" });
	const refused = await call(full, "add_text", { content: "one more" });
	expect(code(refused.outcome)).toBe("conflict");
	expect(await full.list()).toHaveLength(MAX_TEXTS);
});

async function one(library: TextLibrary, content: string, title = "T") {
	const added = await library.add({ content, title, source: "paste" });
	if (!added.ok) throw new Error("not added");
	await library.markPracticed(added.text.id, 7);
	return added.text.id;
}
const read = async (library: TextLibrary, id: string) => (await library.get(id))?.content;

test("a passage can be replaced, and the user is shown the old and new words first", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "桜が咲いた。\n春がきた。\n犬が走る。");
	const { outcome, asked } = await call(library, "update_text", {
		id,
		replacements: [{ find: "春がきた", replace: "夏がきた" }],
	});
	expect(asked).toEqual([
		{
			kind: "update_text",
			title: "T",
			newTitle: null,
			before: 18,
			after: 18,
			edits: [{ kind: "replace", from: "春がきた", to: "夏がきた" }],
			moreEdits: 0,
		},
	]);
	expect(result(outcome)).toMatchObject({ changed: true, id, characters: 18 });
	expect(await read(library, id)).toBe("桜が咲いた。\n夏がきた。\n犬が走る。");
	// The date it was last practised, and the title, stay.
	expect((await library.list())[0]).toMatchObject({ title: "T", lastPracticedAt: 7 });
});

test("replacements run in order, can remove words, and match Windows line breaks and odd forms", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "あ\nい\nう");
	const { outcome, asked } = await call(library, "update_text", {
		id,
		replacements: [
			{ find: "あ\r\nい", replace: "AB" },
			{ find: "AB", replace: "ABC" },
			{ find: "\nう", replace: "" },
		],
	});
	expect(result(outcome).changed).toBe(true);
	expect(await read(library, id)).toBe("ABC");
	expect(asked[0]).toMatchObject({
		edits: [{ to: "AB" }, { from: "AB", to: "ABC" }, { to: "" }],
	});
});

test("a find that is missing, repeated or empty is explained and nothing is asked", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "犬 犬 猫");
	for (const [replacements, words] of [
		[[{ find: "鳥", replace: "x" }], "is not in the text"],
		[[{ find: "犬", replace: "x" }], "appears 2 times"],
		[[{ find: "", replace: "x" }], "is empty"],
		[[{ find: 5, replace: "x" }], "must be text"],
		[["犬"], "must be an object"],
		[
			[
				{ find: "犬 犬", replace: "" },
				{ find: "猫", replace: "" },
			],
			"leave the text empty",
		],
	] as const) {
		const { outcome, asked } = await call(library, "update_text", { id, replacements });
		expect(code(outcome)).toBe("bad_params");
		expect(JSON.stringify(outcome)).toContain(words);
		expect(asked).toEqual([]);
	}
	expect(await read(library, id)).toBe("犬 犬 猫");
});

test("a line can be added at the end, with the old text kept", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "犬が走る");
	const { outcome, asked } = await call(library, "update_text", { id, append: "猫が寝る" });
	expect(result(outcome).changed).toBe(true);
	expect(await read(library, id)).toBe("犬が走る\n猫が寝る");
	expect(asked[0]).toMatchObject({
		edits: [{ kind: "append", text: "猫が寝る" }],
		before: 4,
		after: 9,
	});
});

test("a rewrite replaces everything, and cannot be mixed with piecemeal edits", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "犬が走る");
	const mixed = await call(library, "update_text", { id, content: "x", append: "y" });
	expect(code(mixed.outcome)).toBe("bad_params");
	expect(mixed.asked).toEqual([]);
	const { outcome, asked } = await call(library, "update_text", {
		id,
		content: "新しい文章です。",
	});
	expect(result(outcome).changed).toBe(true);
	expect(await read(library, id)).toBe("新しい文章です。");
	expect(asked[0]).toMatchObject({ edits: [{ kind: "rewrite", preview: "新しい文章です。" }] });
});

test("a title can change alone, and a title-only change shows no wording edits", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "犬が走る", "Old");
	const { outcome, asked } = await call(library, "update_text", { id, title: " New   title " });
	expect(result(outcome)).toMatchObject({ changed: true, title: "New title" });
	expect(asked[0]).toMatchObject({
		title: "Old",
		newTitle: "New title",
		edits: [],
		moreEdits: 0,
	});
	expect(await read(library, id)).toBe("犬が走る");
});

test("a change that changes nothing, or has nothing in it, does not bother the user", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "犬が走る", "Same");
	for (const params of [
		{ id, title: "Same" },
		{ id, replacements: [{ find: "犬", replace: "犬" }] },
		{ id, content: "犬が走る" },
	]) {
		const { outcome, asked } = await call(library, "update_text", params);
		expect(result(outcome)).toEqual({ changed: false });
		expect(asked).toEqual([]);
	}
	for (const params of [{ id }, { id, replacements: [] }, { id, title: "" }]) {
		expect(code((await call(library, "update_text", params)).outcome)).toBe("bad_params");
	}
});

test("declined, unanswered and unknown texts change nothing", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "犬が走る");
	const denied = await call(library, "update_text", { id, append: "x" }, "deny");
	expect(code(denied.outcome)).toBe("denied");
	expect(JSON.stringify(denied.outcome)).toContain("Do not retry");
	expect(code((await call(library, "update_text", { id, append: "x" }, "timeout")).outcome)).toBe(
		"timeout",
	);
	expect(await read(library, id)).toBe("犬が走る");
	expect(code((await call(library, "update_text", { id: "nope", append: "x" })).outcome)).toBe(
		"not_found",
	);
	expect(code((await call(library, "update_text", { append: "x" })).outcome)).toBe("bad_params");
	// Always allow skips the question.
	const quiet = await call(library, "update_text", { id, append: "x" }, "deny", true);
	expect(quiet.asked).toEqual([]);
	expect(await read(library, id)).toBe("犬が走る\nx");
});

test("a change that would clash with another text, or be too large or long, is refused", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "犬");
	await one(library, "猫", "Other");
	const clash = await call(library, "update_text", { id, content: "猫" });
	expect(code(clash.outcome)).toBe("conflict");
	expect(JSON.stringify(clash.outcome)).toContain("already has exactly this content");
	expect(await read(library, id)).toBe("犬");
	const huge = await call(library, "update_text", { id, content: "あ".repeat(800_000) });
	expect(code(huge.outcome)).toBe("bad_params");
	const many = Array.from({ length: MAX_REPLACEMENTS + 1 }, () => ({
		find: "犬",
		replace: "犬",
	}));
	expect(code((await call(library, "update_text", { id, replacements: many })).outcome)).toBe(
		"bad_params",
	);
});

test("a long list of edits shows the first few and counts the rest; long wording is cut", async () => {
	const library = createMemoryLibrary();
	const words = [..."一二三四五六七八九十甲乙"];
	const id = await one(library, words.join("、"));
	const { asked } = await call(library, "update_text", {
		id,
		replacements: words.map((w) => ({ find: w, replace: `${w}!` })),
	});
	expect(asked[0]).toMatchObject({ moreEdits: 12 - SHOWN_EDITS });
	expect((asked[0] as { edits: unknown[] }).edits).toHaveLength(SHOWN_EDITS);
	const longId = await one(library, `${"あ".repeat(EDIT_CHARS + 50)}い`, "Long");
	const cut = await call(library, "update_text", {
		id: longId,
		replacements: [{ find: `${"あ".repeat(EDIT_CHARS + 50)}い`, replace: "x" }],
	});
	const edit = (cut.asked[0] as { edits: { from: string }[] }).edits[0];
	expect(edit.from).toBe(`${"あ".repeat(EDIT_CHARS)}…`);
});

test("deleting asks first with titles and sizes only, then removes exactly those texts", async () => {
	const library = createMemoryLibrary();
	const spring = await seed(library);
	const dog = (await library.list()).find((summary) => summary.id !== spring)?.id ?? "";
	const keep = await one(library, "魚が泳ぐ");
	const { outcome, asked } = await call(library, "delete_texts", {
		ids: [spring, dog, dog, "nope"],
	});
	expect(result(outcome)).toEqual({ deleted: 2, notFound: ["nope"] });
	expect(asked).toHaveLength(1);
	const change = asked[0];
	if (change.kind !== "delete_text") throw new Error("wrong kind");
	expect(change.total).toBe(2);
	expect(change.sample.map((text) => text.title).sort()).toEqual(["Spring", "dog"]);
	expect(change.sample.every((text) => text.characters > 0)).toBe(true);
	// The content of a text about to go is never put in the question.
	expect(JSON.stringify(change)).not.toContain("桜");
	expect(JSON.stringify(change)).not.toContain("犬");
	expect((await library.list()).map((summary) => summary.id)).toEqual([keep]);
});

test("a declined, unanswered or unknown deletion removes nothing; Always allow skips the question", async () => {
	const library = createMemoryLibrary();
	const id = await one(library, "犬が走る");
	const denied = await call(library, "delete_texts", { ids: [id] }, "deny");
	expect(code(denied.outcome)).toBe("denied");
	expect(JSON.stringify(denied.outcome)).toContain("Do not retry");
	expect(code((await call(library, "delete_texts", { ids: [id] }, "timeout")).outcome)).toBe(
		"timeout",
	);
	expect(await read(library, id)).toBe("犬が走る");
	// Nothing to delete: the learner is not asked.
	const none = await call(library, "delete_texts", { ids: ["nope"] });
	expect(code(none.outcome)).toBe("not_found");
	expect(none.asked).toEqual([]);
	expect(code((await call(library, "delete_texts", { ids: [] })).outcome)).toBe("bad_params");
	expect(code((await call(library, "delete_texts", {})).outcome)).toBe("bad_params");
	const quiet = await call(library, "delete_texts", { ids: [id] }, "deny", true);
	expect(quiet.asked).toEqual([]);
	expect(result(quiet.outcome)).toEqual({ deleted: 1, notFound: [] });
	expect(await library.list()).toEqual([]);
});

test("the confirmation names at most a few titles and counts the rest", async () => {
	const library = createMemoryLibrary();
	const ids: string[] = [];
	for (let n = 0; n < SHOWN_DELETIONS + 3; n++) ids.push(await one(library, `文${n}`));
	const { asked } = await call(library, "delete_texts", { ids });
	const change = asked[0];
	if (change.kind !== "delete_text") throw new Error("wrong kind");
	expect(change.total).toBe(SHOWN_DELETIONS + 3);
	expect(change.sample).toHaveLength(SHOWN_DELETIONS);
	expect(await library.list()).toEqual([]);
});

test("deleting texts is one removal, not one call per text", async () => {
	const library = createMemoryLibrary();
	const a = await one(library, "犬が走る");
	const b = await one(library, "猫が寝る");
	library.remove = async () => {
		throw new Error("one at a time is not how it is done");
	};
	let calls = 0;
	const removeMany = library.removeMany;
	library.removeMany = async (ids) => {
		calls++;
		return removeMany(ids);
	};
	const { outcome } = await call(library, "delete_texts", { ids: [a, b, "nope"] });
	expect(result(outcome)).toEqual({ deleted: 2, notFound: ["nope"] });
	expect(calls).toBe(1);
	expect(await library.list()).toEqual([]);
});
