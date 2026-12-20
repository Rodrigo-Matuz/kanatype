import { createDriver, type RawSql, type SqlDriver, type SqlRow } from "./sql";

/**
 * The database file name, relative to the app's data folder. It is opened by the `open_learning_db`
 * command (src-tauri/src/database/mod.rs), which keeps the same name.
 */
export const DATABASE_FILE = "kanatype.db";

/**
 * Opens the learning database (desktop and Android only). The `open_learning_db` command builds
 * the pool on a single connection and registers it with tauri-plugin-sql; this then talks to it
 * through the plugin. It must never call the plugin's `load`, which would replace that pool with a
 * default one that can use several connections (see createDriver in ./sql).
 */
export async function openTauriSql(): Promise<SqlDriver> {
	const { invoke } = await import("@tauri-apps/api/core");
	const { default: Database } = await import("@tauri-apps/plugin-sql");
	const key = await invoke<string>("open_learning_db");
	const db = Database.get(key);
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
