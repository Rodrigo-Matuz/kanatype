import { Database } from "bun:sqlite";
import { createDriver, type RawSql, type SqlDriver, type SqlRow, type SqlValue } from "./sql";

/** A driver over bun:sqlite, for tests: the same SQLite, in memory or in a file. */
export function openTestDriver(path = ":memory:"): SqlDriver & { raw: Database } {
	const db = new Database(path);
	db.exec("PRAGMA foreign_keys = ON");
	const raw: RawSql = {
		async execute(sql, params) {
			const result = db.query(sql).run(...(params as SqlValue[]));
			return { rowsAffected: result.changes };
		},
		async select(sql, params) {
			return db.query(sql).all(...(params as SqlValue[])) as SqlRow[];
		},
		async close() {
			db.close();
		},
	};
	return Object.assign(createDriver(raw), { raw: db });
}
