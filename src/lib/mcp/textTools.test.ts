import { expect, test } from "bun:test";
import { createMemoryLibrary, MAX_TEXTS, type TextLibrary } from "@/lib/textTyping/library";
import { MAX_READ, PREVIEW_CHARS, runTextTool, type TextMethod } from "./textTools";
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
