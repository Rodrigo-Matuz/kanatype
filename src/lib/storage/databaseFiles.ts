/** The database file and the files SQLite keeps next to it, in the app's config folder. */
export const DATABASE_FILE_NAMES = [
	"kanatype.db",
	"kanatype.db-wal",
	"kanatype.db-shm",
	"kanatype.db-journal",
] as const;

/**
 * How the database files are deleted, kept behind an interface so tests can replace it
 * (`setDatabaseFilesForTests`). `tauriDatabaseFiles` is the real one.
 */
export interface DatabaseFiles {
	/** Deletes the database and its side files; a missing file is fine. */
	removeAll(): Promise<void>;
}

/**
 * Deletes the files through the fs plugin. The capabilities allow removing and checking only
 * `kanatype.db*` in the config folder (where tauri-plugin-sql keeps the database), nothing else.
 * Lazy-loaded: the browser build never touches the native plugins.
 */
export const tauriDatabaseFiles: DatabaseFiles = {
	async removeAll() {
		const { remove, exists, BaseDirectory } = await import("@tauri-apps/plugin-fs");
		const baseDir = BaseDirectory.AppConfig;
		for (const name of DATABASE_FILE_NAMES) {
			if (await exists(name, { baseDir })) await remove(name, { baseDir });
		}
	},
};
