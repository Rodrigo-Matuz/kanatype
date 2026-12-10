import { expect, test } from "bun:test";
import { MigrationError, migrate, schemaVersion } from "./migrations";
import { openTestDriver } from "./testDriver";

const count = async (driver: ReturnType<typeof openTestDriver>, table = "t") =>
	Number((await driver.select(`SELECT COUNT(*) AS n FROM ${table}`))[0].n);

test("execute and select bind values and report changes", async () => {
	const db = openTestDriver();
	await db.execute("CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)");
	expect((await db.execute("INSERT INTO t (v) VALUES (?), (?)", ["a", null])).rowsAffected).toBe(
		2,
	);
	expect(await db.select("SELECT v FROM t ORDER BY id")).toEqual([{ v: "a" }, { v: null }]);
});

test("a transaction commits when its work resolves and returns the value", async () => {
	const db = openTestDriver();
	await db.execute("CREATE TABLE t (v TEXT)");
	const value = await db.transaction(async (tx) => {
		await tx.execute("INSERT INTO t VALUES ('a')");
		await tx.execute("INSERT INTO t VALUES ('b')");
		return 42;
	});
	expect(value).toBe(42);
	expect(await count(db)).toBe(2);
});

test("a transaction rolls back every statement when its work throws", async () => {
	const db = openTestDriver();
	await db.execute("CREATE TABLE t (v TEXT PRIMARY KEY)");
	await expect(
		db.transaction(async (tx) => {
			await tx.execute("INSERT INTO t VALUES ('a')");
			await tx.execute("INSERT INTO t VALUES ('a')"); // primary key violation
		}),
	).rejects.toThrow();
	expect(await count(db)).toBe(0);
	// The driver is still usable afterwards.
	await db.execute("INSERT INTO t VALUES ('b')");
	expect(await count(db)).toBe(1);
});

test("calls made while a transaction is open wait for it", async () => {
	const db = openTestDriver();
	await db.execute("CREATE TABLE t (v TEXT)");
	const order: string[] = [];
	const slow = db.transaction(async (tx) => {
		await tx.execute("INSERT INTO t VALUES ('in-tx')");
		await new Promise((resolve) => setTimeout(resolve, 20));
		order.push("tx done");
	});
	const outside = db
		.execute("INSERT INTO t VALUES ('outside')")
		.then(() => order.push("outside"));
	const read = db
		.select("SELECT v FROM t ORDER BY rowid")
		.then((rows) => rows.map((row) => row.v));
	await Promise.all([slow, outside]);
	expect(order).toEqual(["tx done", "outside"]);
	expect(await read).toEqual(["in-tx", "outside"]);
	expect(await count(db)).toBe(2);
});

test("a failed call does not stop the queue", async () => {
	const db = openTestDriver();
	const bad = db.execute("INSERT INTO missing VALUES (1)");
	const good = db.select("SELECT 1 AS one");
	await expect(bad).rejects.toThrow();
	expect(await good).toEqual([{ one: 1 }]);
});

test("migrations run in order, record the version, and run only once", async () => {
	const db = openTestDriver();
	const steps = [
		{ version: 2, statements: ["ALTER TABLE t ADD COLUMN extra TEXT"] },
		{ version: 1, statements: ["CREATE TABLE t (id INTEGER PRIMARY KEY)"] },
	];
	expect(await schemaVersion(db)).toBe(0);
	expect(await migrate(db, steps)).toEqual({ from: 0, to: 2 });
	expect(await schemaVersion(db)).toBe(2);
	expect(await migrate(db, steps)).toEqual({ from: 2, to: 2 });
	await db.execute("INSERT INTO t (extra) VALUES ('x')");
});

test("upgrading keeps existing data", async () => {
	const db = openTestDriver();
	await migrate(db, [
		{ version: 1, statements: ["CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)"] },
	]);
	await db.execute("INSERT INTO t (v) VALUES ('keep')");
	await migrate(db, [
		{ version: 1, statements: ["CREATE TABLE t (id INTEGER PRIMARY KEY, v TEXT)"] },
		{ version: 2, statements: ["ALTER TABLE t ADD COLUMN n INTEGER NOT NULL DEFAULT 7"] },
	]);
	expect(await db.select("SELECT v, n FROM t")).toEqual([{ v: "keep", n: 7 }]);
});

test("a failing step is rolled back whole and leaves the version where it was", async () => {
	const db = openTestDriver();
	const v1 = { version: 1, statements: ["CREATE TABLE a (id INTEGER)"] };
	await migrate(db, [v1]);
	const broken = {
		version: 2,
		statements: ["CREATE TABLE b (id INTEGER)", "INSERT INTO nowhere VALUES (1)"],
	};
	const failure = await migrate(db, [v1, broken]).catch((error) => error);
	expect(failure).toBeInstanceOf(MigrationError);
	expect(failure.kind).toBe("failed");
	expect(failure.version).toBe(2);
	expect(await schemaVersion(db)).toBe(1);
	const tables = (await db.select("SELECT name FROM sqlite_master WHERE type = 'table'")).map(
		(row) => row.name,
	);
	expect(tables).toEqual(["a"]);
});

test("a database from a newer app is refused and left untouched", async () => {
	const db = openTestDriver();
	await migrate(db, [
		{ version: 1, statements: ["CREATE TABLE a (id INTEGER)"] },
		{ version: 2, statements: ["CREATE TABLE b (id INTEGER)"] },
	]);
	const failure = await migrate(db, [
		{ version: 1, statements: ["CREATE TABLE a (id INTEGER)"] },
	]).catch((error) => error);
	expect(failure).toBeInstanceOf(MigrationError);
	expect(failure.kind).toBe("newer");
	expect(await schemaVersion(db)).toBe(2);
});
