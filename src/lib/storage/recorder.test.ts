import { expect, test } from "bun:test";
import type { QuestionResult } from "@/lib/adaptive/model";
import {
	type AttemptRecord,
	createLearningStore,
	type LearningStore,
	type SessionRecord,
} from "./learningStore";
import { migrate } from "./migrations";
import { createRecorder, MAX_ACTIVE_MS, SESSION_GAP_MS } from "./recorder";
import { migrations } from "./schema";
import { openTestDriver } from "./testDriver";

const T0 = Date.UTC(2026, 5, 10, 12);

function result(over: Partial<QuestionResult> = {}): QuestionResult {
	return {
		key: "hiragana:あ",
		format: "type",
		outcome: "correct",
		wrongAnswers: [],
		hinted: false,
		review: false,
		partners: [],
		at: T0,
		shownAs: "hiragana",
		responseMs: 1200,
		activeMs: 1800,
		...over,
	};
}

type Batch = { sessions: readonly SessionRecord[]; attempts: readonly AttemptRecord[] };
function fakeStore(options: { failTimes?: number } = {}) {
	const batches: Batch[] = [];
	let failures = options.failTimes ?? 0;
	const store = {
		async record(batch: Batch) {
			if (failures > 0) {
				failures -= 1;
				throw new Error("disk is full");
			}
			batches.push({
				sessions: batch.sessions.map((s) => ({ ...s })),
				attempts: [...batch.attempts],
			});
		},
	} as unknown as LearningStore;
	return { store, batches };
}

let ids = 0;
const make = (
	store: LearningStore | null,
	extra: Partial<Parameters<typeof createRecorder>[0]> = {},
) =>
	createRecorder({
		getStore: async () => store,
		platform: "desktop",
		uuid: () => `id${++ids}`,
		flushDelayMs: 10_000,
		...extra,
	});

test("one answer becomes exactly one attempt with the right fields, in a new session", async () => {
	const { store, batches } = fakeStore();
	const recorder = make(store);
	recorder.setContext({
		scripts: "hiragana,katakana",
		kanaMode: "paired",
		format: "type",
		jlptLevel: 4,
		jlptScope: "exact",
		language: "pt-BR",
	});
	recorder.record(
		result({
			wrongAnswers: ["ka"],
			hinted: true,
			outcome: "correct",
			key: "pair:あ",
			shownAs: "pair",
			format: "choice-4",
		}),
	);
	await recorder.flush();
	expect(batches).toHaveLength(1);
	const [attempt] = batches[0].attempts;
	expect(batches[0].attempts).toHaveLength(1);
	expect(attempt).toMatchObject({
		promptKey: "pair:あ",
		shownAs: "pair",
		format: "choice-4",
		outcome: "correct",
		firstTry: false,
		wrongCount: 1,
		wrongLabels: ["ka"],
		hinted: true,
		responseMs: 1200,
		activeMs: 1800,
		at: T0,
	});
	const [session] = batches[0].sessions;
	expect(session).toMatchObject({
		id: attempt.sessionId,
		scripts: "hiragana,katakana",
		kanaMode: "paired",
		jlptLevel: 4,
		jlptScope: "exact",
		language: "pt-BR",
		platform: "desktop",
		answered: 1,
		firstTryCorrect: 0,
		bestStreak: 0,
		startedAt: T0,
	});
	await recorder.dispose();
});

test("questions abandoned without an attempt are not recorded, attempted ones are", async () => {
	const { store, batches } = fakeStore();
	const recorder = make(store);
	recorder.record(result({ outcome: "abandoned" }));
	recorder.record(result({ outcome: "abandoned", wrongAnswers: ["x"] }));
	recorder.record(result({ outcome: "abandoned", hinted: true }));
	await recorder.flush();
	expect(batches[0].attempts.map((a) => [a.outcome, a.firstTry])).toEqual([
		["abandoned", false],
		["abandoned", false],
	]);
	await recorder.dispose();
});

test("session totals follow the answers: first-try count and the best run", async () => {
	const { store, batches } = fakeStore();
	const recorder = make(store);
	const outcomes: Partial<QuestionResult>[] = [
		{},
		{},
		{},
		{ wrongAnswers: ["x"] },
		{},
		{},
		{ outcome: "skipped" },
		{},
	];
	for (const [i, over] of outcomes.entries())
		recorder.record(result({ at: T0 + i * 5000, ...over }));
	await recorder.flush();
	const session = batches[0].sessions[0];
	expect(session).toMatchObject({
		answered: 8,
		firstTryCorrect: 6,
		bestStreak: 3,
		endedAt: T0 + 7 * 5000,
		activeMs: 8 * 1800,
	});
	await recorder.dispose();
});

test("a long pause ends the session and the next answer starts a new one", async () => {
	const { store, batches } = fakeStore();
	const recorder = make(store);
	recorder.record(result());
	recorder.record(result({ at: T0 + SESSION_GAP_MS }));
	recorder.record(result({ at: T0 + SESSION_GAP_MS + 1 + SESSION_GAP_MS }));
	await recorder.flush();
	expect(batches[0].sessions).toHaveLength(2);
	expect(batches[0].sessions.map((s) => s.answered)).toEqual([2, 1]);
	expect(new Set(batches[0].attempts.map((a) => a.sessionId)).size).toBe(2);
	await recorder.dispose();
});

test("an answer left open for ages counts for at most two minutes", async () => {
	const { store, batches } = fakeStore();
	const recorder = make(store);
	recorder.record(result({ responseMs: 3_600_000, activeMs: 7_200_000 }));
	recorder.record(result({ responseMs: null, activeMs: 0, at: T0 + 1000 }));
	await recorder.flush();
	expect(batches[0].attempts.map((a) => [a.responseMs, a.activeMs])).toEqual([
		[MAX_ACTIVE_MS, MAX_ACTIVE_MS],
		[null, 0],
	]);
	await recorder.dispose();
});

test("answers are written in batches: by timer, by size, on hide, and on dispose", async () => {
	const { store, batches } = fakeStore();
	const timed = make(store, { flushDelayMs: 15 });
	timed.record(result());
	expect(batches).toHaveLength(0);
	await new Promise((resolve) => setTimeout(resolve, 60));
	expect(batches).toHaveLength(1);
	await timed.dispose();

	const sized = make(store, { maxBuffered: 3 });
	for (let i = 0; i < 3; i++) sized.record(result({ at: T0 + i }));
	await sized.flush();
	expect(batches).toHaveLength(2);
	expect(batches[1].attempts).toHaveLength(3);
	await sized.dispose();

	const last = make(store);
	last.record(result());
	await last.dispose();
	expect(batches).toHaveLength(3);
});

test("a failed write is retried with the next batch and nothing is lost or doubled", async () => {
	const { store, batches } = fakeStore({ failTimes: 1 });
	const recorder = make(store);
	recorder.record(result({ at: T0 }));
	await recorder.flush();
	expect(batches).toHaveLength(0);
	recorder.record(result({ at: T0 + 1000 }));
	await recorder.flush();
	expect(batches).toHaveLength(1);
	expect(batches[0].attempts.map((a) => a.at)).toEqual([T0, T0 + 1000]);
	expect(batches[0].sessions).toHaveLength(1);
	expect(batches[0].sessions[0].answered).toBe(2);
	expect(recorder.failed()).toBe(false);
	await recorder.dispose();
});

test("after three failures in a row recording stops and says so, and record never throws", async () => {
	const { store } = fakeStore({ failTimes: 99 });
	const errors: unknown[] = [];
	const recorder = make(store, { onFailure: (error) => errors.push(error) });
	for (let i = 0; i < 3; i++) {
		recorder.record(result({ at: T0 + i }));
		await recorder.flush();
	}
	expect(recorder.failed()).toBe(true);
	expect(errors).toHaveLength(1);
	expect(() => recorder.record(result())).not.toThrow();
	await recorder.dispose();
});

test("with no database nothing is recorded and nothing breaks", async () => {
	const recorder = make(null);
	recorder.record(result());
	await recorder.flush();
	expect(() => recorder.record(result())).not.toThrow();
	await recorder.dispose();
});

test("recorded into a real database, one answer is one row and totals match", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db);
	const recorder = make(store);
	recorder.record(result());
	recorder.record(result({ at: T0 + 2000, outcome: "skipped" }));
	await recorder.dispose();
	expect(await store.counts()).toMatchObject({ sessions: 1, attempts: 2, days: 1 });
	const [session] = await db.select("SELECT answered, first_try_correct FROM sessions");
	expect(session).toEqual({ answered: 2, first_try_correct: 1 });
});
