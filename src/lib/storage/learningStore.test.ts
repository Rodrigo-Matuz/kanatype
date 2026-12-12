import { expect, test } from "bun:test";
import {
	type AttemptRecord,
	createLearningStore,
	localDay,
	type SessionRecord,
} from "./learningStore";
import { migrate } from "./migrations";
import { migrations, TABLES } from "./schema";
import { openTestDriver } from "./testDriver";

const DAY = 86_400_000;
const T0 = new Date(2026, 5, 10, 12, 0, 0).getTime();

async function setup(now = T0) {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => now });
	return { db, store };
}

const session = (over: Partial<SessionRecord> = {}): SessionRecord => ({
	id: "s1",
	kind: "practice",
	startedAt: T0,
	endedAt: null,
	activeMs: 0,
	scripts: "hiragana",
	kanaMode: "mixed",
	format: "type",
	jlptLevel: 5,
	jlptScope: "through",
	language: "en",
	platform: "desktop",
	answered: 0,
	firstTryCorrect: 0,
	bestStreak: 0,
	...over,
});

let counter = 0;
const attempt = (over: Partial<AttemptRecord> = {}): AttemptRecord => ({
	id: `a${++counter}`,
	sessionId: "s1",
	at: T0,
	promptKey: "hiragana:あ",
	shownAs: "hiragana",
	format: "type",
	outcome: "correct",
	firstTry: true,
	wrongCount: 0,
	wrongLabels: [],
	hinted: false,
	responseMs: 1500,
	activeMs: 2000,
	...over,
});

test("the schema creates exactly the documented tables at the latest version", async () => {
	const { db } = await setup();
	const tables = (
		await db.select("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
	).map((row) => row.name);
	expect(tables).toEqual([...TABLES].sort());
	expect((await db.select("PRAGMA user_version"))[0].user_version).toBe(4);
});

test("one answer becomes one attempt with every field, and updates its day totals", async () => {
	const { store, db } = await setup();
	await store.record({
		sessions: [session({ answered: 1, firstTryCorrect: 1, bestStreak: 1, activeMs: 2000 })],
		attempts: [
			attempt({
				id: "only",
				wrongLabels: ["ka"],
				wrongCount: 1,
				firstTry: false,
				hinted: true,
			}),
		],
	});
	const rows = await db.select("SELECT * FROM attempts");
	expect(rows).toHaveLength(1);
	expect(rows[0]).toMatchObject({
		id: "only",
		session_id: "s1",
		at: T0,
		prompt_key: "hiragana:あ",
		shown_as: "hiragana",
		format: "type",
		outcome: "correct",
		first_try: 0,
		wrong_count: 1,
		wrong_labels: '["ka"]',
		hinted: 1,
		response_ms: 1500,
		active_ms: 2000,
		updated_at: T0,
	});
	const [day] = await db.select("SELECT * FROM rollups_daily");
	expect(day).toMatchObject({
		day: localDay(T0),
		shown_as: "hiragana",
		format: "type",
		answered: 1,
		first_try_correct: 0,
		hinted: 1,
		active_ms: 2000,
		response_ms_sum: 1500,
		response_count: 1,
	});
});

test("day totals add up across batches, split by day, mode and format", async () => {
	const { store, db } = await setup();
	await store.record({
		sessions: [session()],
		attempts: [attempt(), attempt({ outcome: "skipped", firstTry: false, responseMs: null })],
	});
	await store.record({
		sessions: [],
		attempts: [
			attempt(),
			attempt({ shownAs: "pair", promptKey: "pair:あ" }),
			attempt({ at: T0 + DAY }),
		],
	});
	const rows = await db.select(
		"SELECT day, shown_as, answered, first_try_correct, skipped, response_count FROM rollups_daily ORDER BY day, shown_as",
	);
	expect(rows).toEqual([
		{
			day: localDay(T0),
			shown_as: "hiragana",
			answered: 3,
			first_try_correct: 2,
			skipped: 1,
			response_count: 2,
		},
		{
			day: localDay(T0),
			shown_as: "pair",
			answered: 1,
			first_try_correct: 1,
			skipped: 0,
			response_count: 1,
		},
		{
			day: localDay(T0 + DAY),
			shown_as: "hiragana",
			answered: 1,
			first_try_correct: 1,
			skipped: 0,
			response_count: 1,
		},
	]);
});

test("a session is created once and updated by later batches, not duplicated", async () => {
	const { store, db } = await setup();
	await store.record({ sessions: [session()], attempts: [attempt()] });
	await store.record({
		sessions: [
			session({
				endedAt: T0 + 60_000,
				answered: 5,
				firstTryCorrect: 4,
				bestStreak: 3,
				activeMs: 40_000,
				language: "pt-BR",
			}),
		],
		attempts: [],
	});
	const rows = await db.select("SELECT * FROM sessions");
	expect(rows).toHaveLength(1);
	// The start settings never change; the running totals do.
	expect(rows[0]).toMatchObject({
		ended_at: T0 + 60_000,
		answered: 5,
		first_try_correct: 4,
		best_streak: 3,
		active_ms: 40_000,
		language: "en",
	});
});

test("a batch is all or nothing", async () => {
	const { store } = await setup();
	await store.record({ sessions: [session()], attempts: [attempt({ id: "dup" })] });
	const failed = store.record({
		sessions: [],
		attempts: [attempt({ id: "fresh" }), attempt({ id: "dup" })],
	});
	await expect(failed).rejects.toThrow();
	expect((await store.counts()).attempts).toBe(1);
	expect((await store.counts()).days).toBe(1);
});

test("an attempt needs its session", async () => {
	const { store } = await setup();
	await expect(
		store.record({ sessions: [], attempts: [attempt({ sessionId: "ghost" })] }),
	).rejects.toThrow();
});

test("wrong labels are trimmed to three of at most 32 characters", async () => {
	const { store, db } = await setup();
	await store.record({
		sessions: [session()],
		attempts: [attempt({ wrongLabels: ["a", "b", "c", "d", "x".repeat(40)] })],
	});
	expect(
		JSON.parse(String((await db.select("SELECT wrong_labels FROM attempts"))[0].wrong_labels)),
	).toEqual(["a", "b", "c"]);
	await store.record({ sessions: [], attempts: [attempt({ wrongLabels: ["y".repeat(40)] })] });
	const labels = JSON.parse(
		String(
			(await db.select("SELECT wrong_labels FROM attempts ORDER BY rowid DESC LIMIT 1"))[0]
				.wrong_labels,
		),
	);
	expect(labels[0]).toHaveLength(32);
});

test("history starts at the first recorded answer and counts are reported", async () => {
	const { store } = await setup();
	expect(await store.historyStartedAt()).toBeNull();
	await store.record({
		sessions: [session()],
		attempts: [attempt({ at: T0 + 5000 }), attempt({ at: T0 + 1000 })],
	});
	await store.record({ sessions: [], attempts: [attempt({ at: T0 - DAY })] });
	expect(await store.historyStartedAt()).toBe(T0 + 1000);
	expect(await store.counts()).toEqual({
		sessions: 1,
		attempts: 3,
		days: 2,
		baselines: 0,
		challenges: 0,
		cardReviews: 0,
	});
	expect(await store.sizeBytes()).toBeGreaterThan(0);
});

test("retention drops old raw attempts but keeps sessions and day totals", async () => {
	const { store } = await setup();
	await store.record({
		sessions: [session()],
		attempts: [attempt({ at: T0 - 400 * DAY }), attempt({ at: T0 - 10 * DAY }), attempt()],
	});
	expect(await store.purgeAttemptsBefore(T0 - 365 * DAY)).toBe(1);
	expect(await store.counts()).toEqual({
		sessions: 1,
		attempts: 2,
		days: 3,
		baselines: 0,
		challenges: 0,
		cardReviews: 0,
	});
});

test("baselines are saved once as undated totals", async () => {
	const { store } = await setup();
	expect(await store.hasSeededBaselines()).toBe(false);
	await store.saveBaselines([
		{ promptKey: "hiragana:あ", seen: 9, lapses: 2, confusions: { o: 2 } },
	]);
	expect(await store.hasSeededBaselines()).toBe(true);
	const data = await store.exportAll();
	expect(data.baselines).toEqual([
		{ promptKey: "hiragana:あ", seen: 9, lapses: 2, confusions: { o: 2 } },
	]);
});

test("export lists every store, versioned, and delete all empties them", async () => {
	const { store, db } = await setup();
	await store.record({ sessions: [session()], attempts: [attempt()] });
	await store.saveBaselines([
		{ promptKey: "kanji-meaning:日", seen: 1, lapses: 0, confusions: {} },
	]);
	const data = await store.exportAll();
	expect(data).toMatchObject({
		app: "KanaType",
		kind: "learning-data",
		schemaVersion: 4,
		exportedAt: T0,
	});
	expect(data.sessions).toHaveLength(1);
	expect(data.attempts).toHaveLength(1);
	expect(data.attempts[0].firstTry).toBe(true);
	expect(data.dailyTotals).toHaveLength(1);
	expect(data.baselines).toHaveLength(1);
	expect(Object.keys(data.meta).sort()).toEqual(["history_started_at", "seeded_from_progress"]);
	expect(data.cards).toEqual([]);
	await store.deleteAll();
	for (const table of TABLES)
		expect(Number((await db.select(`SELECT COUNT(*) AS n FROM ${table}`))[0].n)).toBe(0);
});

test("a hundred thousand attempts are written and rolled up in a reasonable time", async () => {
	const { store } = await setup();
	await store.record({ sessions: [session()], attempts: [] });
	const started = performance.now();
	for (let batch = 0; batch < 100; batch++) {
		await store.record({
			sessions: [],
			attempts: Array.from({ length: 1000 }, (_, i) =>
				attempt({ at: T0 + (batch * 1000 + i) * 60_000, promptKey: `hiragana:${i % 71}` }),
			),
		});
	}
	expect((await store.counts()).attempts).toBe(100_000);
	expect(performance.now() - started).toBeLessThan(15_000);
});

test("a recovery export keeps the readable sections and names the one that is damaged", async () => {
	const { store, db } = await setup();
	await store.record({ sessions: [session()], attempts: [attempt()] });
	await store.saveBaselines([
		{ promptKey: "hiragana:あ", seen: 3, lapses: 1, confusions: { o: 1 } },
	]);
	const broken = {
		...db,
		select: async (sql: string, params?: readonly (string | number | null)[]) => {
			if (sql.includes("FROM attempts")) throw new Error("database disk image is malformed");
			return db.select(sql, params);
		},
	} as typeof db;
	const damaged = createLearningStore(broken, { now: () => T0 });
	await expect(damaged.exportAll()).rejects.toThrow("malformed");
	const { data, unreadable } = await damaged.exportReadable();
	expect(unreadable).toEqual(["attempts"]);
	expect(data.unreadable).toEqual(["attempts"]);
	expect(data.attempts).toEqual([]);
	expect(data.sessions).toHaveLength(1);
	expect(data.baselines).toHaveLength(1);
	expect(data.dailyTotals).toHaveLength(1);
	expect(data.schemaVersion).toBe(4);
});

test("a damaged label value does not stop the export", async () => {
	const { store, db } = await setup();
	await store.record({ sessions: [session()], attempts: [attempt({ id: "x" })] });
	await db.execute("UPDATE attempts SET wrong_labels = 'not json' WHERE id = 'x'");
	const data = await store.exportAll();
	expect(data.attempts[0].wrongLabels).toEqual([]);
	expect(data.unreadable).toBeUndefined();
});

test("results read all day totals, and the characters and sessions of a window", async () => {
	const { store } = await setup();
	await store.record({
		sessions: [
			session({ id: "s1", startedAt: T0 }),
			session({ id: "s2", startedAt: T0 + DAY }),
		],
		attempts: [
			attempt({ sessionId: "s1", promptKey: "hiragana:あ" }),
			attempt({
				sessionId: "s1",
				promptKey: "hiragana:あ",
				outcome: "skipped",
				firstTry: false,
				responseMs: null,
				activeMs: 3000,
			}),
			attempt({
				sessionId: "s2",
				at: T0 + DAY,
				promptKey: "hiragana:い",
				firstTry: false,
				wrongCount: 1,
				hinted: true,
				responseMs: 4000,
				activeMs: 5000,
			}),
		],
	});
	await store.saveBaselines([{ promptKey: "hiragana:う", seen: 5, lapses: 1, confusions: {} }]);

	const everything = await store.readResults(null);
	expect(everything.sessions).toBe(2);
	expect(everything.baselines).toBe(1);
	expect(everything.days).toEqual([
		{
			day: localDay(T0),
			shownAs: "hiragana",
			format: "type",
			answered: 2,
			firstTryCorrect: 1,
			skipped: 1,
			hinted: 0,
			activeMs: 5000,
			responseMsSum: 1500,
			responseCount: 1,
		},
		{
			day: localDay(T0 + DAY),
			shownAs: "hiragana",
			format: "type",
			answered: 1,
			firstTryCorrect: 0,
			skipped: 0,
			hinted: 1,
			activeMs: 5000,
			responseMsSum: 4000,
			responseCount: 1,
		},
	]);
	expect(everything.characters).toEqual([
		{
			promptKey: "hiragana:あ",
			answered: 2,
			firstTryCorrect: 1,
			skipped: 1,
			hinted: 0,
			activeMs: 5000,
			responseMsSum: 1500,
			responseCount: 1,
		},
		{
			promptKey: "hiragana:い",
			answered: 1,
			firstTryCorrect: 0,
			skipped: 0,
			hinted: 1,
			activeMs: 5000,
			responseMsSum: 4000,
			responseCount: 1,
		},
	]);

	// A window starting after the first day: day totals stay whole, the rest follows the window.
	const later = await store.readResults(T0 + DAY / 2);
	expect(later.days).toHaveLength(2);
	expect(later.sessions).toBe(1);
	expect(later.characters.map((c) => c.promptKey)).toEqual(["hiragana:い"]);
});

test("results from an empty history are empty, not an error", async () => {
	const { store } = await setup();
	expect(await store.readResults(null)).toEqual({
		days: [],
		characters: [],
		sessions: 0,
		baselines: 0,
		sessionStats: { count: 0, activeMs: 0, longestMs: 0, answered: 0, bestStreak: 0 },
	});
});

test("session figures cover sessions with answers that started inside the window", async () => {
	const { store } = await setup();
	await store.record({
		sessions: [
			session({
				id: "old",
				startedAt: T0 - 10 * DAY,
				activeMs: 900_000,
				answered: 50,
				bestStreak: 30,
			}),
			session({ id: "a", startedAt: T0, activeMs: 60_000, answered: 10, bestStreak: 4 }),
			session({
				id: "b",
				startedAt: T0 + 1000,
				activeMs: 180_000,
				answered: 20,
				bestStreak: 9,
			}),
			session({
				id: "empty",
				startedAt: T0 + 2000,
				activeMs: 5000,
				answered: 0,
				bestStreak: 0,
			}),
		],
		attempts: [],
	});
	expect((await store.readResults(T0 - 1)).sessionStats).toEqual({
		count: 2,
		activeMs: 240_000,
		longestMs: 180_000,
		answered: 30,
		bestStreak: 9,
	});
	// The window decides: all time includes the old long session.
	expect((await store.readResults(null)).sessionStats).toMatchObject({
		count: 3,
		longestMs: 900_000,
		bestStreak: 30,
	});
	// The plain session count still counts the empty one.
	expect((await store.readResults(T0 - 1)).sessions).toBe(3);
});

test("old attempts are purged but the day totals stay, so Results keeps the long view", async () => {
	const { store } = await setup();
	await store.record({
		sessions: [session()],
		attempts: [attempt({ promptKey: "hiragana:あ" })],
	});
	await store.purgeAttemptsBefore(T0 + 1);
	const data = await store.readResults(null);
	expect(data.characters).toEqual([]);
	expect(data.days[0]?.answered).toBe(1);
});

test("insight data holds the period before the window and the wrong answers inside it", async () => {
	const { store } = await setup();
	await store.record({
		sessions: [session({ id: "s1" }), session({ id: "s2", startedAt: T0 - 10 * DAY })],
		attempts: [
			attempt({
				sessionId: "s2",
				at: T0 - 10 * DAY,
				firstTry: false,
				wrongCount: 1,
				wrongLabels: ["x"],
			}),
			attempt({ sessionId: "s2", at: T0 - 10 * DAY + 1 }),
			attempt({
				sessionId: "s1",
				at: T0,
				firstTry: false,
				wrongCount: 2,
				wrongLabels: ["nu", "ma"],
			}),
			attempt({ sessionId: "s1", at: T0 + 1 }),
		],
	});
	const data = await store.readInsightData(T0 - DAY, T0 - 20 * DAY);
	expect(data.previous.map((c) => [c.promptKey, c.answered, c.firstTryCorrect])).toEqual([
		["hiragana:あ", 2, 1],
	]);
	// Only attempts inside the window, and only those with wrong answers.
	expect(data.mistakes).toEqual([{ promptKey: "hiragana:あ", labels: ["nu", "ma"] }]);
	expect((await store.readInsightData(T0 - DAY, null)).previous).toEqual([]);
});

test("the export carries the learner's cards with how well each is known", async () => {
	const { store } = await setup();
	await store.cards.addMany([{ deck: ["D"], tags: ["t"], front: "犬", answers: ["dog"] }]);
	const [card] = await store.cards.list();
	await store.cards.saveMemory(card.id, { strength: 0.6, seen: 2, times: [1500] });
	const data = await store.exportAll();
	expect(data.cards).toHaveLength(1);
	expect(data.cards[0]).toMatchObject({
		front: "犬",
		answers: ["dog"],
		deck: ["D"],
		tags: ["t"],
		memory: { strength: 0.6, seen: 2, times: [1500] },
	});
});
