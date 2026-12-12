import { afterEach, beforeEach, expect, test } from "bun:test";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
	classifyDatabaseError,
	closeDatabase,
	databaseStatus,
	openLearningStore,
	RAW_RETENTION_MS,
	readRecoverable,
	reportDatabaseFailure,
	resetDatabase,
	resetDatabaseForTests,
	retryDatabase,
	setDatabaseFilesForTests,
} from "./database";
import { MigrationError, migrate } from "./migrations";
import { migrations } from "./schema";
import { openTestDriver } from "./testDriver";

let folder = "";
const filePath = () => join(folder, "kanatype.db");
beforeEach(() => {
	folder = mkdtempSync(join(tmpdir(), "kt-db-"));
});
afterEach(async () => {
	// Windows will not delete a file that is still open.
	await closeDatabase();
	resetDatabaseForTests();
	rmSync(folder, { recursive: true, force: true });
});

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
	expect((await db.select("PRAGMA user_version"))[0].user_version).toBe(4);
});

test("a file that cannot be opened gives null and an unavailable status, not an exception", async () => {
	const store = await openLearningStore(async () => {
		throw new Error("locked");
	});
	expect(store).toBeNull();
	expect(databaseStatus()).toEqual({
		state: "unavailable",
		problem: "unreachable",
		reason: "locked",
	});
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

const garbage = () =>
	writeFileSync(filePath(), Buffer.from("this is not a sqlite file ".repeat(400)));
const filesIn = (path: string) => ({
	async removeAll() {
		for (const suffix of ["", "-wal", "-shm", "-journal"])
			rmSync(path + suffix, { force: true });
	},
});

test("errors are sorted into the four problems the data page knows", () => {
	expect(classifyDatabaseError(new MigrationError("newer", "newer", 9))).toBe("newer");
	expect(classifyDatabaseError(new MigrationError("step", "failed", 1))).toBe("failed");
	expect(classifyDatabaseError(new Error("file is not a database"))).toBe("corrupt");
	expect(classifyDatabaseError(new Error("database disk image is malformed"))).toBe("corrupt");
	expect(
		classifyDatabaseError(
			new MigrationError(
				"Migration to version 1 failed: database disk image is malformed",
				"failed",
				1,
			),
		),
	).toBe("corrupt");
	expect(classifyDatabaseError(new Error("database is locked"))).toBe("unreachable");
	expect(classifyDatabaseError("unable to open database file")).toBe("unreachable");
});

test("a damaged file gives a corrupt status, and the file itself is not touched", async () => {
	garbage();
	const before = readFileSync(filePath());
	expect(await openLearningStore(async () => openTestDriver(filePath()))).toBeNull();
	expect(databaseStatus()).toMatchObject({ state: "unavailable", problem: "corrupt" });
	expect(readFileSync(filePath()).equals(before)).toBe(true);
});

test("recovery export on a damaged file never throws and says nothing could be read", async () => {
	garbage();
	await openLearningStore(async () => openTestDriver(filePath()));
	const found = await readRecoverable();
	expect(found?.data.attempts).toEqual([]);
	expect(found?.unreadable).toEqual(
		expect.arrayContaining(["sessions", "attempts", "dailyTotals", "baselines"]),
	);
	expect(found?.data.unreadable).toEqual(found?.unreadable);
});

test("starting a new history deletes the damaged files and opens a working, empty database", async () => {
	garbage();
	await openLearningStore(async () => openTestDriver(filePath()));
	expect(await resetDatabase(filesIn(filePath()))).toBe(true);
	expect(databaseStatus()).toEqual({ state: "ready" });
	const store = await openLearningStore();
	expect(await store?.counts()).toEqual({
		sessions: 0,
		attempts: 0,
		days: 0,
		baselines: 0,
		challenges: 0,
		cardReviews: 0,
	});
	expect(readFileSync(filePath()).subarray(0, 15).toString()).toBe("SQLite format 3");
});

test("if the files cannot be deleted nothing is lost and the problem stays reported", async () => {
	garbage();
	await openLearningStore(async () => openTestDriver(filePath()));
	const stuck = { removeAll: async () => Promise.reject(new Error("in use")) };
	expect(await resetDatabase(stuck)).toBe(false);
	expect(existsSync(filePath())).toBe(true);
	expect(databaseStatus()).toMatchObject({ state: "unavailable", problem: "corrupt" });
});

test("a file from a newer app is reported as newer and its contents stay readable", async () => {
	const db = openTestDriver(filePath());
	await migrate(db, migrations);
	await db.execute(
		"INSERT INTO sessions (id, kind, started_at, active_ms, scripts, kana_mode, format, jlpt_level, jlpt_scope, language, platform, updated_at) VALUES ('s','practice',1,0,'hiragana','mixed','type',5,'through','en','desktop',1)",
	);
	await db.execute("PRAGMA user_version = 99");
	await db.close();
	expect(await openLearningStore(async () => openTestDriver(filePath()))).toBeNull();
	expect(databaseStatus()).toMatchObject({ state: "unavailable", problem: "newer" });
	const found = await readRecoverable();
	expect(found?.data.sessions).toHaveLength(1);
	expect(found?.data.schemaVersion).toBe(99);
	expect(await retryDatabase()).toBeNull();
	expect(databaseStatus()).toMatchObject({ problem: "newer" });
});

test("trying again reopens the file: a database that was busy works the second time", async () => {
	let busy = true;
	const open = async () => {
		if (busy) throw new Error("database is locked");
		return openTestDriver(filePath());
	};
	expect(await openLearningStore(open)).toBeNull();
	expect(databaseStatus()).toMatchObject({ problem: "unreachable" });
	busy = false;
	expect(await retryDatabase()).not.toBeNull();
	expect(databaseStatus()).toEqual({ state: "ready" });
});

test("write failures reported by the recorder are classified too", () => {
	reportDatabaseFailure(new Error("database or disk is full"));
	expect(databaseStatus()).toMatchObject({ state: "unavailable", problem: "unreachable" });
});

test("the default delete goes through the provider that tests can replace", async () => {
	let removed = 0;
	setDatabaseFilesForTests({
		removeAll: async () => {
			removed += 1;
		},
	});
	await openLearningStore(async () => openTestDriver(filePath()));
	await resetDatabase();
	expect(removed).toBe(1);
});
