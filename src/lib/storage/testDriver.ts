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

/**
 * The same driver, except that inside a transaction the `nth` DELETE throws. For proving that a
 * multi-statement delete is all or nothing.
 */
export function failingDelete(db: SqlDriver, nth: number): SqlDriver {
	return {
		...db,
		transaction: (work) =>
			db.transaction((tx) => {
				let deletes = 0;
				return work({
					select: tx.select,
					execute: async (sql, params) => {
						if (/^\s*DELETE/i.test(sql) && ++deletes === nth)
							throw new Error("disk full");
						return tx.execute(sql, params);
					},
				});
			}),
	};
}
