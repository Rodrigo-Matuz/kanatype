import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { openLearningStore, resetDatabaseForTests } from "@/lib/storage/database";
import { openTestDriver } from "@/lib/storage/testDriver";
import { createMemoryLibrary } from "./library";
import { applyInput, beginTyping, createTyping, finishTyping, metrics } from "./typing";

type Schema = {
	required?: string[];
	properties?: Record<string, unknown>;
	additionalProperties?: boolean;
	oneOf?: Schema[];
};

/** The JSON Schemas in docs/SERVICES.md, by the name in the comment above each one. */
function schemas(): Record<string, Schema> {
	const text = readFileSync("docs/SERVICES.md", "utf8").replace(/\r\n/g, "\n");
	const found: Record<string, Schema> = {};
	for (const match of text.matchAll(/<!-- schema: (\w+) -->\n```json\n([\s\S]*?)\n```/g)) {
		found[match[1]] = JSON.parse(match[2]) as Schema;
	}
	return found;
}

/** The schema says exactly the fields the code returns: no more, no fewer, all required. */
function expectMatches(schema: Schema, value: object) {
	expect(schema.additionalProperties).toBe(false);
	const fields = Object.keys(value).sort();
	expect(Object.keys(schema.properties ?? {}).sort()).toEqual(fields);
	expect([...(schema.required ?? [])].sort()).toEqual(fields);
}

test("SERVICES.md has every schema, and they parse", () => {
	expect(Object.keys(schemas()).sort()).toEqual([
		"AddTextInput",
		"AddTextResult",
		"ChallengeResult",
		"TextRecord",
		"TextSummary",
	]);
});

test("TextSummary and TextRecord describe what both libraries return", async () => {
	const all = schemas();
	const memory = createMemoryLibrary();
	await memory.add({ content: "吾輩は猫である。", source: "paste" });
	const sqlStore = await openLearningStore(async () => openTestDriver());
	try {
		const sql = sqlStore?.texts;
		expect(sql).toBeDefined();
		await sql?.add({ content: "吾輩は猫である。", source: "file", fileName: "neko.txt" });
		for (const library of [memory, sql]) {
			const [summary] = (await library?.list()) ?? [];
			expectMatches(all.TextSummary, summary);
			const record = await library?.get(summary.id);
			expectMatches(all.TextRecord, record ?? {});
		}
	} finally {
		resetDatabaseForTests();
	}
});

test("AddTextInput names the fields of the input, and AddTextResult the results", async () => {
	const all = schemas();
	expect(Object.keys(all.AddTextInput.properties ?? {}).sort()).toEqual([
		"content",
		"fileName",
		"source",
		"title",
	]);
	const memory = createMemoryLibrary();
	const added = await memory.add({ content: "abc", source: "paste" });
	const [ok, failed] = all.AddTextResult.oneOf ?? [];
	expect(added.ok).toBe(true);
	if (added.ok) expectMatches(ok, added);
	const blank = await memory.add({ content: "  \n ", source: "paste" });
	expect(blank).toEqual({ ok: false, reason: "blank" });
	expectMatches(failed, blank);
	const reasons = (failed.properties?.reason as { enum: string[] } | undefined)?.enum ?? [];
	expect(reasons).toContain("blank");
	expect(reasons).toContain("too-large");
	expect(reasons).toContain("library-full");
	const tooLarge = await memory.add({
		content: "x".repeat(2 * 1024 * 1024 + 1),
		source: "paste",
	});
	expect(tooLarge).toEqual({ ok: false, reason: "too-large" });
});

test("ChallengeResult describes what the log returns", async () => {
	const all = schemas();
	const store = await openLearningStore(async () => openTestDriver());
	try {
		let state = beginTyping(createTyping("あい"), 0);
		state = applyInput(state, "あい", 2000);
		state = finishTyping(state, 2000);
		const recorded = await store?.challenges.record({
			textId: null,
			at: 1,
			metrics: metrics(state),
		});
		expectMatches(all.ChallengeResult, recorded ?? {});
		const [listed] = (await store?.challenges.list()) ?? [];
		expectMatches(all.ChallengeResult, listed);
		const entry = (all.ChallengeResult.properties?.errorGraphemes ?? {}) as { items?: Schema };
		expect(entry.items?.required).toEqual(["grapheme", "count"]);
	} finally {
		resetDatabaseForTests();
	}
});
