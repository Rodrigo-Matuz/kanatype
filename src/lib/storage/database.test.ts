import { afterEach, expect, test } from "bun:test";
import {
	databaseStatus,
	openLearningStore,
	RAW_RETENTION_MS,
	resetDatabaseForTests,
} from "./database";
import { migrate } from "./migrations";
import { migrations } from "./schema";
import { openTestDriver } from "./testDriver";

afterEach(() => resetDatabaseForTests());

test("opening creates the schema once, and the same store is returned afterwards", async () => {
	let opened = 0;
	const db = openTestDriver();
	const open = async () => {
		opened += 1;
		return db;
	};
	const [a, b] = await Promise.all([openLearningStore(open), openLearningStore(open)]);
	expect(a).not.toBeNull();
	expect(b).toBe(a);
	expect(opened).toBe(1);
	expect(databaseStatus()).toEqual({ state: "ready" });
	expect((await db.select("PRAGMA user_version"))[0].user_version).toBe(1);
});

test("a file that cannot be opened gives null and an unavailable status, not an exception", async () => {
	const store = await openLearningStore(async () => {
		throw new Error("locked");
	});
	expect(store).toBeNull();
	expect(databaseStatus()).toEqual({ state: "unavailable", reason: "locked" });
});

test("a database from a newer app is refused, not damaged", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	await db.execute("PRAGMA user_version = 99");
	expect(await openLearningStore(async () => db)).toBeNull();
	expect(databaseStatus().state).toBe("unavailable");
	expect((await db.select("PRAGMA user_version"))[0].user_version).toBe(99);
});

test("opening deletes raw answers older than 12 months and keeps the daily totals", async () => {
	const db = openTestDriver();
	await migrate(db, migrations);
	const now = Date.now();
	await db.execute(
		"INSERT INTO sessions (id, kind, started_at, active_ms, scripts, kana_mode, format, jlpt_level, jlpt_scope, language, platform, updated_at) VALUES ('s','practice',?,0,'hiragana','mixed','type',5,'through','en','desktop',?)",
		[now, now],
	);
	for (const [id, at] of [
		["old", now - RAW_RETENTION_MS - 1000],
		["new", now - 1000],
	] as const) {
		await db.execute(
			"INSERT INTO attempts (id, session_id, at, prompt_key, shown_as, format, outcome, first_try, wrong_count, wrong_labels, hinted, response_ms, active_ms, updated_at) VALUES (?, 's', ?, 'hiragana:あ','hiragana','type','correct',1,0,'[]',0,1,1,?)",
			[id, at, now],
		);
	}
	await db.execute(
		"INSERT INTO rollups_daily (day, shown_as, format, answered, updated_at) VALUES ('2025-01-01','hiragana','type',1,?)",
		[now],
	);
	await openLearningStore(async () => db);
	expect((await db.select("SELECT id FROM attempts")).map((row) => row.id)).toEqual(["new"]);
	expect((await db.select("SELECT COUNT(*) AS n FROM rollups_daily"))[0].n).toBe(1);
});
