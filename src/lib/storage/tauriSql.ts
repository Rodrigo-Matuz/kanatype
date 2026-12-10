import { createDriver, type RawSql, type SqlDriver, type SqlRow } from "./sql";

/** The database file name, relative to the app's data folder. */
export const DATABASE_FILE = "kanatype.db";

/** Opens the learning database through tauri-plugin-sql (desktop and Android only). */
export async function openTauriSql(file = DATABASE_FILE): Promise<SqlDriver> {
	const { default: Database } = await import("@tauri-apps/plugin-sql");
	const db = await Database.load(`sqlite:${file}`);
	const raw: RawSql = {
		async execute(sql, params) {
			const result = await db.execute(sql, [...params]);
			return { rowsAffected: result.rowsAffected };
		},
		select: (sql, params) => db.select<SqlRow[]>(sql, [...params]),
		async close() {
			await db.close();
		},
	};
	return createDriver(raw);
}
