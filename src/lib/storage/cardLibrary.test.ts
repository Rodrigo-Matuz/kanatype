import { expect, test } from "bun:test";
import { type CardLibrary, createMemoryCardLibrary, MAX_LIBRARY_CARDS } from "@/lib/cards/library";
import { updateMemory } from "@/lib/cards/memory";
import type { ParsedCard } from "@/lib/cards/parse";
import { createSqlCardLibrary } from "./cardLibrary";
import { createLearningStore } from "./learningStore";
import { migrate } from "./migrations";
import { migrations } from "./schema";
import { failingDelete, openTestDriver } from "./testDriver";

const T0 = 1_700_000_000_000;

async function sqlLibrary(): Promise<CardLibrary> {
	const db = openTestDriver();
	await migrate(db, migrations);
	let n = 0;
	return createSqlCardLibrary(db, { now: () => T0 + n++, uuid: () => `id${n}` });
}
const memoryLibrary = async (): Promise<CardLibrary> => {
	let n = 0;
	return createMemoryCardLibrary({ now: () => T0 + n++, uuid: () => `id${n}` });
};

const card = (
	front: string,
	answers: string[] = [],
	deck: string[] = [],
	tags: string[] = [],
): ParsedCard => ({
	deck,
	tags,
	front,
	answers,
});

for (const [name, make] of [
	["SQLite", sqlLibrary],
	["memory", memoryLibrary],
] as const) {
	test(`${name}: cards are stored as given, with their deck, tags and answers`, async () => {
		const library = await make();
		const result = await library.addMany([
			card("犬", ["dog", "hound"], ["Animals", "Pets"], ["n5"]),
			card("猫"),
		]);
		expect(result).toEqual({ added: 2, duplicates: 0, skipped: 0 });
		const cards = await library.list();
		expect(cards.map((c) => [c.front, c.answers, c.deck, c.tags])).toEqual([
			["犬", ["dog", "hound"], ["Animals", "Pets"], ["n5"]],
			["猫", [], [], []],
		]);
		// A card nobody has answered has the empty memory.
		expect(cards[0].memory).toEqual({ strength: 0, seen: 0, times: [] });
	});

	test(`${name}: the same card (deck, front and answers) is not added twice`, async () => {
		const library = await make();
		await library.addMany([card("犬", ["dog"], ["A"])]);
		const again = await library.addMany([
			card("犬", ["dog"], ["A"]),
			card("犬", ["dog"], ["B"]), // another deck: a different card
			card("犬", ["hound"], ["A"]), // other answers: a different card
		]);
		expect(again).toEqual({ added: 2, duplicates: 1, skipped: 0 });
		expect((await library.list()).length).toBe(3);
		// Duplicates inside one batch count too.
		const batch = await library.addMany([card("x"), card("x")]);
		expect(batch).toEqual({ added: 1, duplicates: 1, skipped: 0 });
	});

	test(`${name}: decks count cards directly and with their sub-decks, and filters include sub-decks`, async () => {
		const library = await make();
		await library.addMany([
			card("a", [], ["Japanese", "Food"]),
			card("b", [], ["Japanese", "Food"]),
			card("c", [], ["Japanese", "Animals"]),
			card("d", [], ["Japanese"]),
			card("e", [], ["Japanese 2"]),
			card("f"),
		]);
		expect(await library.decks()).toEqual([
			{ path: ["Japanese"], cards: 1, total: 4 },
			{ path: ["Japanese", "Animals"], cards: 1, total: 1 },
			{ path: ["Japanese", "Food"], cards: 2, total: 2 },
			{ path: ["Japanese 2"], cards: 1, total: 1 },
		]);
		const japanese = await library.list({ deck: ["Japanese"] });
		expect(japanese.map((c) => c.front).sort()).toEqual(["a", "b", "c", "d"]);
		expect((await library.list({ deck: ["Japanese", "Food"] })).length).toBe(2);
		expect((await library.list({ deck: [] })).length).toBe(6);
	});

	test(`${name}: a deck name with % or _ is matched literally`, async () => {
		const library = await make();
		await library.addMany([
			card("a", [], ["100%"]),
			card("b", [], ["1000"]),
			card("c", [], ["a_b"]),
			card("d", [], ["axb"]),
		]);
		expect((await library.list({ deck: ["100%"] })).map((c) => c.front)).toEqual(["a"]);
		expect((await library.list({ deck: ["a_b"] })).map((c) => c.front)).toEqual(["c"]);
		expect(await library.removeDeck(["a_b"])).toBe(1);
		expect((await library.list()).length).toBe(3);
	});

	test(`${name}: tags are listed once, sorted, and can filter`, async () => {
		const library = await make();
		await library.addMany([
			card("a", [], [], ["n5", "food"]),
			card("b", [], [], ["food"]),
			card("c"),
		]);
		expect(await library.tags()).toEqual(["food", "n5"]);
		expect((await library.list({ tag: "food" })).length).toBe(2);
		expect((await library.list({ tag: "n5" })).length).toBe(1);
	});

	test(`${name}: editing changes the card but cannot make it a copy of another`, async () => {
		const library = await make();
		await library.addMany([card("a", ["x"]), card("b", ["y"])]);
		const [first, second] = await library.list();
		expect(await library.update(first.id, { front: "a2", tags: ["t"] })).toBe(true);
		// The second would now be the same card as the first (same deck, front and answers).
		expect(await library.update(second.id, { front: "a2", answers: ["x"] })).toBe(false);
		expect(await library.update(second.id, { front: "a2", answers: ["y"] })).toBe(true);
		expect(await library.update("missing", { front: "z" })).toBe(false);
		const after = await library.list();
		expect(after.find((c) => c.id === first.id)?.tags).toEqual(["t"]);
	});

	test(`${name}: removing a card, a deck or everything`, async () => {
		const library = await make();
		await library.addMany([
			card("a", [], ["D"]),
			card("b", [], ["D", "S"]),
			card("c", [], ["E"]),
		]);
		const [a] = await library.list({ deck: ["E"] });
		expect(await library.remove(a.id)).toBe(true);
		expect(await library.remove(a.id)).toBe(false);
		expect(await library.removeDeck(["D"])).toBe(2);
		expect(await library.list()).toEqual([]);
		await library.addMany([card("x"), card("y")]);
		expect(await library.removeAll()).toBe(2);
		expect((await library.usage()).count).toBe(0);
	});

	test(`${name}: memory is saved per card and reset without touching the cards`, async () => {
		const library = await make();
		await library.addMany([card("a", ["x"]), card("b", ["y"])]);
		const [first] = await library.list();
		const memory = updateMemory(
			updateMemory({ strength: 0, seen: 0, times: [] }, 0.8, 2500),
			0.4,
		);
		await library.saveMemory(first.id, memory);
		await library.saveMemory(first.id, { ...memory, seen: memory.seen + 1 });
		const saved = (await library.list()).find((c) => c.id === first.id);
		expect(saved?.memory.seen).toBe(3);
		expect(saved?.memory.times).toEqual([2500]);
		expect(saved?.memory.strength).toBeCloseTo(memory.strength, 10);
		// A card that is not there is ignored.
		await library.saveMemory("missing", memory);
		await library.resetMemory();
		expect((await library.list()).map((c) => c.memory.seen)).toEqual([0, 0]);
		expect((await library.list()).length).toBe(2);
	});

	test(`${name}: usage counts cards and bytes`, async () => {
		const library = await make();
		await library.addMany([card("犬", ["dog"])]);
		const usage = await library.usage();
		expect(usage.count).toBe(1);
		expect(usage.bytes).toBeGreaterThan(5);
	});
}

test("SQLite: a full library skips the rest and says how many", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const library = createSqlCardLibrary(db);
	await db.execute(
		`WITH RECURSIVE n(i) AS (SELECT 1 UNION ALL SELECT i + 1 FROM n WHERE i < ${MAX_LIBRARY_CARDS})
		 INSERT INTO cards (id, deck, front, answers, tags, content_key, created_at, updated_at)
		 SELECT 'x' || i, '', 'f' || i, '[]', '[]', 'k' || i, 1, 1 FROM n`,
	);
	const result = await library.addMany([card("new one"), card("another")]);
	expect(result).toEqual({ added: 0, duplicates: 0, skipped: 2 });
});

test("Delete all learning data clears card memory and keeps the cards", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const library = createSqlCardLibrary(db);
	await library.addMany([card("a", ["x"])]);
	const [first] = await library.list();
	await library.saveMemory(first.id, { strength: 0.7, seen: 2, times: [1000] });
	const store = createLearningStore(db);
	await store.deleteAll();
	const [after] = await library.list();
	expect(after.front).toBe("a");
	expect(after.memory).toEqual({ strength: 0, seen: 0, times: [] });
});

test("deleting a card removes its memory", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const library = createSqlCardLibrary(db);
	await library.addMany([card("a")]);
	const [first] = await library.list();
	await library.saveMemory(first.id, { strength: 0.5, seen: 1, times: [] });
	await library.remove(first.id);
	expect((await db.select("SELECT COUNT(*) AS n FROM card_memory"))[0].n).toBe(0);
});

for (const [name, make] of [
	["SQLite", sqlLibrary],
	["memory", memoryLibrary],
] as const) {
	test(`${name}: count, getMany and removeMany work without listing the library`, async () => {
		const library = await make();
		expect(await library.count()).toBe(0);
		expect(await library.getMany(["x"])).toEqual([]);
		expect(await library.removeMany([])).toBe(0);
		await library.addMany([card("a"), card("b", ["y"]), card("c"), card("d")]);
		const [a, b, c, d] = await library.list();
		expect(await library.count()).toBe(4);

		// getMany answers in the order asked, once each, with memory, and skips unknown ids.
		await library.saveMemory(b.id, { strength: 0.5, seen: 2, times: [900] });
		const got = await library.getMany([d.id, "ghost", b.id, d.id]);
		expect(got.map((card) => card.id)).toEqual([d.id, b.id]);
		expect(got[1]).toEqual({ ...b, memory: { strength: 0.5, seen: 2, times: [900] } });
		expect(got[0]).toEqual(d);

		// removeMany counts what existed, ignores repeats and unknown ids, and keeps the rest.
		expect(await library.removeMany([a.id, a.id, "ghost", c.id])).toBe(2);
		expect((await library.list()).map((card) => card.id)).toEqual([b.id, d.id]);
		expect(await library.count()).toBe(2);
		expect(await library.removeMany([a.id])).toBe(0);
	});

	test(`${name}: removeMany takes a card's memory with it and handles more ids than one statement holds`, async () => {
		const library = await make();
		await library.addMany(Array.from({ length: 250 }, (_, index) => card(`c${index}`)));
		const ids = (await library.list()).map((card) => card.id);
		await library.saveMemory(ids[0], { strength: 0.5, seen: 1, times: [] });
		expect((await library.getMany(ids)).length).toBe(250);
		expect(await library.removeMany(ids.slice(0, 249))).toBe(249);
		expect(await library.count()).toBe(1);
		expect((await library.list())[0].id).toBe(ids[249]);
		expect(await library.removeMany(ids)).toBe(1);
		expect(await library.count()).toBe(0);
	});
}

test("SQLite: removeMany is one transaction, so a failure part-way removes nothing", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	let n = 0;
	const library = createSqlCardLibrary(db, { now: () => T0 + n++, uuid: () => `id${n}` });
	await library.addMany(Array.from({ length: 250 }, (_, index) => card(`c${index}`)));
	const ids = (await library.list()).map((card) => card.id);
	await library.saveMemory(ids[0], { strength: 0.5, seen: 1, times: [] });

	// 250 ids are three DELETE statements; the second one fails.
	const flaky = createSqlCardLibrary(failingDelete(db, 2));
	await expect(flaky.removeMany(ids)).rejects.toThrow("disk full");
	expect(await library.count()).toBe(250);
	expect((await db.select("SELECT COUNT(*) AS n FROM card_memory"))[0].n).toBe(1);

	// Without the failure the same call removes them all.
	expect(await library.removeMany(ids)).toBe(250);
	expect(await library.count()).toBe(0);
});
