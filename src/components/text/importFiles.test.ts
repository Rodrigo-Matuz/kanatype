import { expect, test } from "bun:test";
import { MAX_FILE_BYTES, MAX_FILES_PER_IMPORT } from "@/lib/textTyping/decode";
import { createMemoryLibrary } from "@/lib/textTyping/library";
import { buildPassages } from "@/lib/textTyping/passages";
import { importFiles, reimport } from "./importFiles";

const utf8 = (text: string) => new TextEncoder().encode(text);
// File parts must sit on a plain ArrayBuffer, not a shared one.
const file = (name: string, bytes: Uint8Array<ArrayBuffer> | string) =>
	new File([typeof bytes === "string" ? utf8(bytes) : bytes], name, { type: "text/plain" });
// "こんにちは。今日は天気がいいですね。" is not needed; five hiragana in Shift_JIS is enough.
const SHIFT_JIS_KONNICHIWA = Uint8Array.from([
	0x82, 0xb1, 0x82, 0xf1, 0x82, 0xc9, 0x82, 0xbf, 0x82, 0xcd,
]);

test("several files at once: each gets its own result, and one bad file does not stop the rest", async () => {
	const library = createMemoryLibrary();
	const { items, skipped } = await importFiles(library, [
		file("one.txt", "吾輩は猫である。\n名前はまだ無い。"),
		file("empty.txt", ""),
		file("binary.txt", Uint8Array.from([0, 1, 2, 0, 0, 255, 0, 3, 0, 0, 0, 0])),
		file("two.txt", "The quick brown fox jumps over the lazy dog."),
		file("one-again.txt", "吾輩は猫である。\n名前はまだ無い。"),
	]);
	expect(skipped).toBe(0);
	expect(items.map((item) => `${item.name}:${item.outcome.kind}`)).toEqual([
		"one.txt:added",
		"empty.txt:failed",
		"binary.txt:failed",
		"two.txt:added",
		"one-again.txt:duplicate",
	]);
	expect((await library.usage()).count).toBe(2);
});

test("a Japanese-encoded file is read, kept for a second reading, and can be read another way", async () => {
	const library = createMemoryLibrary();
	const { items } = await importFiles(library, [file("sjis.txt", SHIFT_JIS_KONNICHIWA)]);
	const [item] = items;
	expect(item.outcome.kind).toBe("added");
	expect(item.outcome.kind === "added" && item.outcome.encoding).toBe("shift_jis");
	expect(item.bytes).toBeDefined();
	const [stored] = await library.list();
	expect((await library.get(stored.id))?.content).toBe("こんにちは");
	// Choosing another encoding replaces the first reading instead of adding a second text.
	const wrong = await reimport(library, item, "euc-jp");
	expect((await library.usage()).count).toBe(1);
	expect(
		(await library.get(wrong.outcome.kind === "added" ? wrong.outcome.textId : ""))?.content,
	).not.toBe("こんにちは");
	await reimport(library, wrong, "shift_jis");
	const [again] = await library.list();
	expect((await library.get(again.id))?.content).toBe("こんにちは");
	expect((await library.usage()).count).toBe(1);
});

test("a file over 2 MB is refused by its size, without being read", async () => {
	const library = createMemoryLibrary();
	let read = false;
	const big = file("big.txt", "x");
	Object.defineProperty(big, "size", { value: MAX_FILE_BYTES + 1 });
	big.arrayBuffer = async () => {
		read = true;
		return new ArrayBuffer(0);
	};
	const { items } = await importFiles(library, [big]);
	expect(items[0].outcome).toEqual({ kind: "failed", reason: "too-large" });
	expect(read).toBe(false);
});

test("only the first 50 files are taken, and the rest are counted", async () => {
	const library = createMemoryLibrary();
	const files = Array.from({ length: MAX_FILES_PER_IMPORT + 7 }, (_, i) =>
		file(`f${i}.txt`, `Text number ${i} with enough words to be its own text.`),
	);
	const { items, skipped } = await importFiles(library, files);
	expect(items.length).toBe(MAX_FILES_PER_IMPORT);
	expect(skipped).toBe(7);
	expect((await library.usage()).count).toBe(MAX_FILES_PER_IMPORT);
});

test("a 2 MB file is stored and cut into passages quickly", async () => {
	const library = createMemoryLibrary();
	const paragraph = "吾輩は猫である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。\n\n";
	const text = paragraph
		.repeat(Math.ceil((MAX_FILE_BYTES - 16) / utf8(paragraph).length))
		.slice(0, 600_000);
	const bytes = utf8(text);
	expect(bytes.length).toBeGreaterThan(1_000_000);
	expect(bytes.length).toBeLessThanOrEqual(MAX_FILE_BYTES);
	const started = performance.now();
	const { items } = await importFiles(library, [file("long.txt", bytes)]);
	expect(items[0].outcome.kind).toBe("added");
	const record = await library.get(
		items[0].outcome.kind === "added" ? items[0].outcome.textId : "",
	);
	for (const length of [
		{ kind: "paragraph" },
		{ kind: "chars", target: 300 },
		{ kind: "whole" },
	] as const) {
		expect(buildPassages(record?.content ?? "", length).length).toBeGreaterThan(0);
	}
	// Generous: this guards against something quadratic, not against a slow machine.
	expect(performance.now() - started).toBeLessThan(5000);
});
