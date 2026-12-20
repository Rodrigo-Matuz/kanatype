import { useCallback } from "react";
import { backupFolder } from "@/lib/storage/autoBackup";
import { backupFiles } from "@/lib/storage/backupFile";
import { notifyLearningDataChanged, notifyLibraryChanged } from "@/lib/storage/changes";
import { openLearningStore } from "@/lib/storage/database";
import {
	type BackupData,
	type BackupProblem,
	type BackupSummary,
	parseBackup,
} from "@/lib/storage/restore";

/**
 * The outcome of picking a backup file: `cancelled` (no file chosen), `refused` (with why), or
 * `ready` with the parsed data and a summary to show before replacing anything.
 */
export type ChosenBackup =
	| { status: "cancelled" }
	| { status: "refused"; problem: BackupProblem | "unreadable" }
	| { status: "ready"; data: BackupData; summary: BackupSummary };

/** The outcome of reading `text` as a backup: ready to restore, or refused with the reason. */
function checked(text: string): ChosenBackup {
	const parsed = parseBackup(text);
	return parsed.ok
		? { status: "ready", data: parsed.data, summary: parsed.summary }
		: { status: "refused", problem: parsed.problem };
}

/** Picking a backup file and putting it back, in two steps so the page can ask before replacing. */
export function useRestore(): {
	/** Asks for a file and reads it. Nothing is changed. */
	choose: () => Promise<ChosenBackup>;
	/** Reads the backup `name` from the automatic backup folder. Nothing is changed. */
	fromFolder: (name: string) => Promise<ChosenBackup>;
	/**
	 * Saves a copy of what is stored now, then replaces it with the backup. `failed` means nothing
	 * was replaced (the copy could not be saved, or the replacement was rolled back).
	 */
	restore: (data: BackupData) => Promise<"done" | "failed">;
} {
	const choose = useCallback(async (): Promise<ChosenBackup> => {
		let text: string | null;
		try {
			text = await backupFiles().pick();
		} catch {
			return { status: "refused", problem: "unreadable" };
		}
		return text === null ? { status: "cancelled" } : checked(text);
	}, []);

	const fromFolder = useCallback(async (name: string): Promise<ChosenBackup> => {
		try {
			return checked(await backupFolder().read(name));
		} catch {
			return { status: "refused", problem: "unreadable" };
		}
	}, []);

	const restore = useCallback(async (data: BackupData) => {
		try {
			const store = await openLearningStore();
			if (!store) return "failed";
			await backupFiles().writeSafetyCopy(await store.exportAll());
			await store.restoreAll(data);
			return "done";
		} catch {
			return "failed";
		} finally {
			// Whatever happened, what a page shows may have changed.
			notifyLearningDataChanged();
			notifyLibraryChanged();
		}
	}, []);

	return { choose, fromFolder, restore };
}
