import { Database } from "bun:sqlite";
import { createDriver, type RawSql, type SqlDriver, type SqlRow, type SqlValue } from "./sql";

/** A driver over bun:sqlite, for tests: the same SQLite, in memory or in a file. */
export function openTestDriver(path = ":memory:"): SqlDriver & { raw: Database } {
	const db = new Database(path);
	db.exec("PRAGMA foreign_keys = ON");
	const raw: RawSql = {
		async execute(sql, params) {
			// Statements are finalized after use: bun keeps cached ones alive, and a connection with live
			// statements stays open after close(), which locks the file on Windows.
			const statement = db.query(sql);
			try {
				return { rowsAffected: statement.run(...(params as SqlValue[])).changes };
			} finally {
				statement.finalize();
			}
		},
		async select(sql, params) {
			const statement = db.query(sql);
			try {
				return statement.all(...(params as SqlValue[])) as SqlRow[];
			} finally {
				statement.finalize();
			}
		},
		async close() {
			db.close();
		},
	};
	return Object.assign(createDriver(raw), { raw: db });
}
