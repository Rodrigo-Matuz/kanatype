import { expect, test } from "bun:test";
import { createLearningStore } from "./learningStore";
import { migrate } from "./migrations";
import { migrations } from "./schema";
import { openTestDriver } from "./testDriver";

const DAY = 86_400_000;
const T0 = new Date(2026, 5, 10, 12, 0, 0).getTime();

async function setup() {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => T0 });
	await store.cards.addMany([
		{ deck: ["Kanji"], tags: [], front: "犬", answers: ["dog"] },
		{ deck: [], tags: [], front: "水", answers: [] },
	]);
	const [dog, water] = await store.cards.list();
	return { db, store, dog, water };
}

test("an answer is kept with the card, the time, how it went, and nothing of the card's content", async () => {
	const { db, store, dog } = await setup();
	const saved = await store.cardReviews.record({
		cardId: dog.id,
		at: T0,
		mode: "typed",
		result: 0.5,
		firstTry: true,
		hinted: true,
		timeMs: null,
	});
	expect(saved).toMatchObject({ cardId: dog.id, mode: "typed", result: 0.5, hinted: true });
	expect(await store.cardReviews.list()).toEqual([saved]);
	// The table has no column that could hold the wording, the folder or what was typed.
	const columns = (await db.select("PRAGMA table_info(card_reviews)")).map((row) => row.name);
	expect(columns).toEqual([
		"id",
		"card_id",
		"at",
		"mode",
		"result",
		"first_try",
		"hinted",
		"time_ms",
		"updated_at",
	]);
	const raw = JSON.stringify(await db.select("SELECT * FROM card_reviews"));
	expect(raw).not.toContain("犬");
	expect(raw).not.toContain("dog");
	expect(raw).not.toContain("Kanji");
});

test('only an "I remember" answer keeps a time, in whole milliseconds; results stay between 0 and 1', async () => {
	const { store, dog, water } = await setup();
	const base = { at: T0, firstTry: true, hinted: false } as const;
	const yes = await store.cardReviews.record({
		...base,
		cardId: water.id,
		mode: "remembered",
		result: 0.9,
		timeMs: 1234.6,
	});
	expect(yes.timeMs).toBe(1235);
	const typed = await store.cardReviews.record({
		...base,
		cardId: dog.id,
		mode: "typed",
		result: 7,
		timeMs: 900,
	});
	expect(typed.timeMs).toBeNull();
	expect(typed.result).toBe(1);
	const skipped = await store.cardReviews.record({
		...base,
		cardId: dog.id,
		mode: "skipped",
		result: Number.NaN,
		timeMs: 50,
	});
	expect(skipped.timeMs).toBeNull();
	expect(skipped.result).toBe(0);
});

test("deleting a card keeps its reviews, unnamed; a card that is gone is never named", async () => {
	const { store, dog, water } = await setup();
	const input = {
		at: T0,
		mode: "typed",
		result: 1,
		firstTry: true,
		hinted: false,
		timeMs: null,
	} as const;
	await store.cardReviews.record({ ...input, cardId: dog.id });
	await store.cardReviews.record({ ...input, cardId: water.id });
	expect(await store.cards.remove(dog.id)).toBe(true);
	const list = await store.cardReviews.list();
	expect(list).toHaveLength(2);
	expect(list.filter((row) => row.cardId === null)).toHaveLength(1);
	expect(await store.cardReviews.list({ cardId: water.id })).toHaveLength(1);
	// A review of a card deleted while it was on screen is kept without a name, not refused.
	const late = await store.cardReviews.record({ ...input, cardId: dog.id });
	expect(late.cardId).toBe(dog.id);
	expect((await store.cardReviews.list({ limit: 1 }))[0].cardId).toBeNull();
});

test("reviews older than 12 months are removed, newer ones stay", async () => {
	const { store, dog } = await setup();
	const input = {
		cardId: dog.id,
		mode: "typed",
		result: 1,
		firstTry: true,
		hinted: false,
		timeMs: null,
	} as const;
	await store.cardReviews.record({ ...input, at: T0 - 400 * DAY });
	await store.cardReviews.record({ ...input, at: T0 - 10 * DAY });
	expect(await store.purgeCardReviewsBefore(T0 - 365 * DAY)).toBe(1);
	expect((await store.counts()).cardReviews).toBe(1);
});

test("Delete all learning data clears reviews and keeps the cards; export lists them", async () => {
	const { store, dog } = await setup();
	await store.cardReviews.record({
		cardId: dog.id,
		at: T0,
		mode: "typed",
		result: 1,
		firstTry: true,
		hinted: false,
		timeMs: null,
	});
	const exported = await store.exportAll();
	expect(exported.cardReviews).toHaveLength(1);
	expect(JSON.stringify(exported.cardReviews)).not.toContain("犬");
	await store.deleteAll();
	expect(await store.cardReviews.count()).toBe(0);
	expect(await store.cards.list()).toHaveLength(2);
});

test("a database from before this table gains it without losing anything", async () => {
	const db = openTestDriver();
	await migrate(
		db,
		migrations.filter((step) => step.version <= 3),
	);
	const old = createLearningStore(db, { now: () => T0 });
	await old.cards.addMany([{ deck: [], tags: [], front: "犬", answers: ["dog"] }]);
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => T0 });
	expect(await store.cards.list()).toHaveLength(1);
	expect(await store.cardReviews.count()).toBe(0);
});
