import { expect, test } from "bun:test";
import { addExampleTexts, EXAMPLE_TEXTS, hasExampleTexts } from "./examples";
import { createMemoryLibrary } from "./library";
import { buildPassages } from "./passages";

const byId = (id: string) => EXAMPLE_TEXTS.find((text) => text.id === id)?.content ?? "";
// Punctuation and spacing allowed in a text that is "only" one script.
const FREE = "、。・ー \n";

test("there are three examples: hiragana only, katakana only, and kanji with kana", () => {
	expect(EXAMPLE_TEXTS.map((text) => text.id)).toEqual(["hiragana", "katakana", "mixed"]);
	expect(byId("hiragana")).toMatch(new RegExp(`^[\u3041-\u3096${FREE}]+$`));
	expect(byId("katakana")).toMatch(new RegExp(`^[\u30A1-\u30FA${FREE}]+$`));
	const mixed = byId("mixed");
	expect(mixed).toMatch(/[\u4E00-\u9FFF]/);
	expect(mixed).toMatch(/[\u3041-\u3096]/);
	expect(mixed).toMatch(/[\u30A1-\u30FA]/);
});

test("each example is long enough to practise and has several paragraphs for the passage buttons", () => {
	for (const text of EXAMPLE_TEXTS) {
		expect([...text.content].length, text.id).toBeGreaterThan(120);
		expect([...text.content].length, text.id).toBeLessThan(1000);
		expect(
			buildPassages(text.content, { kind: "paragraph" }).length,
			text.id,
		).toBeGreaterThanOrEqual(2);
	}
});

test("adding the examples gives each its own title, and a second time adds nothing", async () => {
	const library = createMemoryLibrary();
	const titles = { hiragana: "H", katakana: "K", mixed: "M" } as const;
	expect(await addExampleTexts(library, (id) => titles[id])).toEqual({
		added: 3,
		duplicates: 0,
		failed: 0,
	});
	expect((await library.list()).map((text) => text.title).sort()).toEqual(["H", "K", "M"]);
	expect(await addExampleTexts(library, (id) => titles[id])).toEqual({
		added: 0,
		duplicates: 3,
		failed: 0,
	});
});

test("the examples count as added when all three are there, under any title", async () => {
	const library = createMemoryLibrary();
	expect(await hasExampleTexts(library)).toBe(false);
	await library.add({ content: byId("hiragana"), source: "paste", title: "My own name" });
	await library.add({ content: byId("katakana"), source: "paste" });
	expect(await hasExampleTexts(library)).toBe(false);
	await library.add({ content: byId("mixed"), source: "paste", title: "Ejemplo" });
	expect(await hasExampleTexts(library)).toBe(true);
});

test("a library with other texts only does not count", async () => {
	const library = createMemoryLibrary();
	await library.add({ content: "こんにちは、せかい。", source: "paste" });
	expect(await hasExampleTexts(library)).toBe(false);
});
