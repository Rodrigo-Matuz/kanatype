import { expect, test } from "bun:test";
import { emptyProgress, type Progress, type PromptStats } from "@/lib/adaptive/model";
import { baselinesFrom, seedBaselinesOnce } from "./baselines";
import { createLearningStore } from "./learningStore";
import { migrate } from "./migrations";
import { migrations } from "./schema";
import { openTestDriver } from "./testDriver";

const stats = (over: Partial<PromptStats>): PromptStats => ({
	recognize: 0.5,
	recall: 0.5,
	stability: 3,
	seen: 0,
	lapses: 0,
	lastSeen: 0,
	lastSeenAt: 0,
	lastRecallAt: 0,
	dueAt: null,
	step: 0,
	confusions: {},
	...over,
});

const progress = (): Progress => ({
	...emptyProgress(),
	prompts: {
		"hiragana:め": stats({ seen: 12, lapses: 3, confusions: { nu: 2 } }),
		"hiragana:あ": stats({ seen: 4 }),
		"katakana:ア": stats({ seen: 0 }),
	},
});

test("baselines keep seen, lapses and confusions for characters that were asked, sorted", () => {
	expect(baselinesFrom(progress())).toEqual([
		{ promptKey: "hiragana:あ", seen: 4, lapses: 0, confusions: {} },
		{ promptKey: "hiragana:め", seen: 12, lapses: 3, confusions: { nu: 2 } },
	]);
	expect(baselinesFrom(emptyProgress())).toEqual([]);
});

test("seeding happens once, even for an empty progress, and later progress is not mixed in", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db);
	expect(await seedBaselinesOnce(store, emptyProgress())).toBe(true);
	expect(await seedBaselinesOnce(store, progress())).toBe(false);
	expect((await store.counts()).baselines).toBe(0);
});

test("seeding from existing progress stores it undated", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db);
	expect(await seedBaselinesOnce(store, progress())).toBe(true);
	expect((await store.counts()).baselines).toBe(2);
	expect((await store.exportAll()).baselines[1]).toEqual({
		promptKey: "hiragana:め",
		seen: 12,
		lapses: 3,
		confusions: { nu: 2 },
	});
});
