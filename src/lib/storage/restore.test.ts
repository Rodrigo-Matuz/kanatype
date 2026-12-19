import { expect, test } from "bun:test";
import {
	type AttemptRecord,
	createLearningStore,
	type LearningExport,
	type SessionRecord,
} from "./learningStore";
import { migrate } from "./migrations";
import { LATEST_SCHEMA, parseBackup } from "./restore";
import { migrations } from "./schema";
import { openTestDriver } from "./testDriver";

const T0 = new Date(2026, 5, 10, 12, 0, 0).getTime();

async function emptyStore() {
	const db = openTestDriver();
	await migrate(db, migrations);
	return { db, store: createLearningStore(db, { now: () => T0 }) };
}

const session = (over: Partial<SessionRecord> = {}): SessionRecord => ({
	id: "s1",
	kind: "practice",
	startedAt: T0,
	endedAt: T0 + 60_000,
	activeMs: 60_000,
	scripts: "hiragana",
	kanaMode: "mixed",
	format: "type",
	jlptLevel: 5,
	jlptScope: "through",
	language: "en",
	platform: "desktop",
	answered: 2,
	firstTryCorrect: 1,
	bestStreak: 1,
	...over,
});
const attempt = (id: string, over: Partial<AttemptRecord> = {}): AttemptRecord => ({
	id,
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
const metrics = {
	characters: 10,
	typed: 10,
	correct: 9,
	incorrect: 1,
	corrected: 0,
	firstTryCorrect: 9,
	firstTryWrong: 1,
	deleted: 0,
	activeMs: 30_000,
	idleMs: 0,
	idleGaps: 0,
	cpm: 18,
	wpm5: null,
	accuracy: 0.9,
	completed: false,
	errorGraphemes: [{ grapheme: "か", count: 1 }],
};

/** A store with a little of everything: history, a text and its runs, cards, memory, reviews. */
async function fullStore() {
	const made = await emptyStore();
	const { store } = made;
	await store.record({
		sessions: [session()],
		attempts: [attempt("a1"), attempt("a2", { firstTry: false, wrongCount: 1 })],
	});
	await store.saveBaselines([
		{ promptKey: "hiragana:あ", seen: 3, lapses: 1, confusions: { お: 2 } },
	]);
	const added = await store.texts.add({ content: "こんにちは。\nさようなら。", source: "paste" });
	if (!added.ok) throw new Error("text not added");
	await store.challenges.record({ textId: added.text.id, at: T0, metrics });
	await store.challenges.record({ textId: null, at: T0 + 1, metrics });
	await store.cards.addMany([
		{ deck: ["Kanji", "N5"], tags: ["a"], front: "犬", answers: ["dog"] },
		{ deck: [], tags: [], front: "水", answers: [] },
	]);
	const [dog] = (await store.cards.list()).filter((c) => c.front === "犬");
	await store.cards.saveMemory(dog.id, { strength: 0.75, seen: 4, times: [1200, 900] });
	await store.cardReviews.record({
		cardId: dog.id,
		at: T0,
		mode: "typed",
		result: 1,
		firstTry: true,
		hinted: false,
		timeMs: 900,
	});
	return made;
}

test("a backup restores into an empty database exactly as it was exported", async () => {
	const { store: source } = await fullStore();
	const exported = await source.exportAll();
	const parsed = parseBackup(JSON.stringify(exported));
	if (!parsed.ok) throw new Error(`not parsed: ${parsed.problem}`);

	const { store: target, db } = await emptyStore();
	const result = await target.restoreAll(parsed.data);
	expect(result).toEqual({ skippedAttempts: 0 });
	expect(await target.exportAll()).toEqual(exported);
	// The same card id kept its memory, and a run of a deleted text is still an unnamed run.
	expect((await db.select("SELECT COUNT(*) AS n FROM card_memory"))[0].n).toBe(1);
	expect(exported.textChallenges.some((run) => run.textId === null)).toBe(true);
});

test("restoring replaces what is there now, and leaves nothing of it behind", async () => {
	const { store: source } = await fullStore();
	const exported = await source.exportAll();
	const parsed = parseBackup(JSON.stringify(exported));
	if (!parsed.ok) throw new Error("not parsed");

	const { store: target } = await emptyStore();
	await target.texts.add({ content: "ちがうテキスト", source: "paste" });
	await target.cards.addMany([{ deck: [], tags: [], front: "火", answers: ["fire"] }]);
	await target.record({
		sessions: [session({ id: "other" })],
		attempts: [attempt("x1", { sessionId: "other" })],
	});
	await target.restoreAll(parsed.data);

	const after = await target.exportAll();
	expect(after.texts.map((t) => t.content)).toEqual(exported.texts.map((t) => t.content));
	expect(after.cards.map((c) => c.front).sort()).toEqual(["犬", "水"].sort());
	expect(after.sessions.map((s) => s.id)).toEqual(["s1"]);
	expect(after.attempts.map((a) => a.id)).toEqual(["a1", "a2"]);
});

test("a restore that fails halfway changes nothing", async () => {
	const { store, db } = await fullStore();
	const before = await store.exportAll();
	const parsed = parseBackup(JSON.stringify(before));
	if (!parsed.ok) throw new Error("not parsed");
	// Valid to read, but two attempts share an id in the data handed over: the database refuses it.
	const broken = {
		...parsed.data,
		sessions: [session({ id: "new" })],
		attempts: [attempt("same", { sessionId: "new" }), attempt("same", { sessionId: "new" })],
		texts: [],
		cards: [],
	};
	await expect(store.restoreAll(broken)).rejects.toThrow();
	expect(await store.exportAll()).toEqual(before);
	expect((await db.select("PRAGMA foreign_key_check")).length).toBe(0);
});

test("answers whose session is not in the file are left out and counted", async () => {
	const { store: source } = await fullStore();
	const exported = await source.exportAll();
	exported.attempts.push(attempt("orphan", { sessionId: "nobody" }));
	const parsed = parseBackup(JSON.stringify(exported));
	if (!parsed.ok) throw new Error("not parsed");
	const { store: target } = await emptyStore();
	expect(await target.restoreAll(parsed.data)).toEqual({ skippedAttempts: 1 });
	expect((await target.exportAll()).attempts.map((a) => a.id)).toEqual(["a1", "a2"]);
});

test("an older backup replaces only what its version had, and keeps the rest", async () => {
	const { store: source } = await fullStore();
	const exported = await source.exportAll();
	// What version 2 wrote: history, texts and typing runs, but no cards and no card reviews yet.
	const { cards: _cards, cardReviews: _reviews, ...older } = exported;
	const parsed = parseBackup(JSON.stringify({ ...older, schemaVersion: 2 }));
	if (!parsed.ok) throw new Error("not parsed");
	expect(parsed.summary.cards).toBe(0);

	const { store: target } = await emptyStore();
	await target.cards.addMany([{ deck: [], tags: [], front: "火", answers: ["fire"] }]);
	await target.restoreAll(parsed.data);
	const after = await target.exportAll();
	expect(after.cards.map((c) => c.front)).toEqual(["火"]);
	expect(after.texts).toHaveLength(1);
	expect(after.sessions).toHaveLength(1);
});

test("a file with cards but no card reviews (version 3) clears reviews that would lose their card", async () => {
	const { store: source } = await fullStore();
	const exported = await source.exportAll();
	const { cardReviews: _reviews, ...older } = exported;
	const parsed = parseBackup(JSON.stringify({ ...older, schemaVersion: 3 }));
	if (!parsed.ok) throw new Error("not parsed");
	const { store: target } = await fullStore();
	await target.restoreAll(parsed.data);
	expect((await target.exportAll()).cardReviews).toEqual([]);
});

test("the summary counts what the file holds, and names what a damaged database could not give", async () => {
	const { store } = await fullStore();
	const exported: LearningExport = { ...(await store.exportAll()), unreadable: ["attempts"] };
	const parsed = parseBackup(JSON.stringify(exported));
	if (!parsed.ok) throw new Error("not parsed");
	expect(parsed.summary).toEqual({
		exportedAt: T0,
		schemaVersion: LATEST_SCHEMA,
		sessions: 1,
		attempts: 2,
		days: 1,
		typingRuns: 2,
		cardReviews: 1,
		texts: 1,
		cards: 2,
		unreadable: ["attempts"],
	});
});

test("files that are not a usable backup are refused with the reason, and never read further", async () => {
	const { store } = await fullStore();
	const good = await store.exportAll();
	const refuse = (value: unknown) => {
		const parsed = parseBackup(typeof value === "string" ? value : JSON.stringify(value));
		return parsed.ok ? "ok" : parsed.problem;
	};
	expect(refuse("not json at all")).toBe("not-json");
	expect(refuse("")).toBe("not-json");
	expect(refuse([1, 2])).toBe("not-kanatype");
	expect(refuse({ app: "Other", kind: "learning-data" })).toBe("not-kanatype");
	expect(refuse({ ...good, kind: "something-else" })).toBe("not-kanatype");
	expect(refuse({ ...good, schemaVersion: LATEST_SCHEMA + 1 })).toBe("newer");
	for (const bad of [0, -1, 1.5, "4", null]) {
		expect(refuse({ ...good, schemaVersion: bad })).toBe("damaged");
	}
	expect(refuse({ ...good, exportedAt: "yesterday" })).toBe("damaged");
	expect(refuse(good)).toBe("ok");
});

test("a damaged part is refused, and the reason names it", async () => {
	const { store } = await fullStore();
	const good = await store.exportAll();
	const detail = (value: unknown) => {
		const parsed = parseBackup(JSON.stringify(value));
		return parsed.ok ? "ok" : parsed.detail;
	};
	const withoutKey = (key: keyof LearningExport) => {
		const copy: Record<string, unknown> = { ...good };
		delete copy[key];
		return copy;
	};
	// A section its version should have is missing, or a row has a wrong type.
	expect(detail(withoutKey("cards"))).toBe("cards");
	expect(detail(withoutKey("meta"))).toBe("meta");
	expect(detail({ ...good, sessions: "none" })).toBe("sessions");
	expect(detail({ ...good, texts: [{ ...good.texts[0], content: 5 }] })).toBe("texts");
	expect(detail({ ...good, cards: [{ ...good.cards[0], answers: "dog" }] })).toBe("cards");
	expect(detail({ ...good, attempts: [{ ...good.attempts[0], at: "now" }] })).toBe("attempts");
	expect(detail({ ...good, meta: { a: 1 } })).toBe("meta");
	// The same id twice, or the same card twice under two ids.
	expect(detail({ ...good, texts: [good.texts[0], good.texts[0]] })).toBe("texts: repeated id");
	expect(detail({ ...good, cards: [good.cards[0], { ...good.cards[0], id: "other" }] })).toBe(
		"cards: the same card twice",
	);
});

test("numbers that are not finite are refused (JSON cannot carry them, but a hand edit can try)", () => {
	const parsed = parseBackup(
		'{"app":"KanaType","kind":"learning-data","schemaVersion":1,"exportedAt":1e999,"meta":{},"sessions":[],"attempts":[],"dailyTotals":[],"baselines":[]}',
	);
	expect(parsed.ok).toBe(false);
});
