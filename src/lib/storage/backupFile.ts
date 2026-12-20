import { capabilities } from "@/lib/platform/platform";
import { serializeExport } from "./exportFile";
import type { LearningExport } from "./learningStore";

/** The copy of the data that a restore saves before it replaces anything, in the app's folder. */
export const SAFETY_COPY_NAME = "before-restore.json";

/**
 * How the restore flow reaches files: picking the backup to restore and keeping the safety copy.
 * `tauriBackupFiles` is the real one; tests replace it with `setBackupFilesForTests`.
 */
export interface BackupFiles {
	/** Asks which backup file to restore, and returns its text; null if the user cancels. */
	pick(): Promise<string | null>;
	/** Saves what is stored now, before a restore replaces it. Throws if it cannot. */
	writeSafetyCopy(data: LearningExport): Promise<void>;
	/** Deletes that copy (a missing file is fine). */
	removeSafetyCopy(): Promise<void>;
}

/**
 * Through the dialog and fs plugins. The capabilities allow reading only the file the user picks (the
 * dialog adds it to the allowed files) and writing or deleting only `before-restore.json` in the
 * config folder. Lazy-loaded: the browser build never touches the native plugins.
 */
export const tauriBackupFiles: BackupFiles = {
	async pick() {
		const { open } = await import("@tauri-apps/plugin-dialog");
		// Android's picker names files by type, and other apps do not always call a .json file JSON.
		const filters = capabilities().androidApp
			? undefined
			: [{ name: "JSON", extensions: ["json"] }];
		const path = await open({ multiple: false, directory: false, filters });
		if (typeof path !== "string") return null;
		const { readTextFile } = await import("@tauri-apps/plugin-fs");
		return readTextFile(path);
	},
	async writeSafetyCopy(data) {
		const { writeTextFile, BaseDirectory } = await import("@tauri-apps/plugin-fs");
		await writeTextFile(SAFETY_COPY_NAME, serializeExport(data), {
			baseDir: BaseDirectory.AppConfig,
		});
	},
	async removeSafetyCopy() {
		const { remove, exists, BaseDirectory } = await import("@tauri-apps/plugin-fs");
		const baseDir = BaseDirectory.AppConfig;
		if (await exists(SAFETY_COPY_NAME, { baseDir }))
			await remove(SAFETY_COPY_NAME, { baseDir });
	},
};

let files: BackupFiles = tauriBackupFiles;
/**
 * The file access used to pick a backup and save the safety copy: the Tauri plugins unless
 * replaced for tests.
 */
export const backupFiles = (): BackupFiles => files;

/** Replaces how backups are picked and saved (tests). */
export function setBackupFilesForTests(replacement: BackupFiles | null) {
	files = replacement ?? tauriBackupFiles;
}
