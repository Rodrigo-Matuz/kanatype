import { useCallback, useEffect, useState } from "react";
import { capabilities } from "@/lib/platform/platform";
import {
	type BackupListing,
	type BackupOutcome,
	type BackupProblem,
	backupFolder,
	problemOf,
	runAutoBackup,
	scheduleAutoBackup,
} from "@/lib/storage/autoBackup";

/**
 * What Privacy and data shows about automatic backup: `unsupported` (not the desktop app),
 * `loading`, `off` (no folder chosen), or `on` with the folder, the backups found in it (newest
 * first) and the problem reaching it, if any.
 */
export type AutoBackupState =
	| { kind: "unsupported" }
	| { kind: "loading" }
	| { kind: "off" }
	| { kind: "on"; folder: string; backups: BackupListing[]; problem: BackupProblem | null };

/**
 * Starts the checks that make backups while the desktop app runs: one shortly after launch, then
 * every few hours. Does nothing until a folder is chosen, and nothing outside the desktop app.
 */
export function useAutoBackupSchedule(): void {
	useEffect(() => {
		if (!capabilities().desktopApp) return;
		return scheduleAutoBackup(() => void runAutoBackup());
	}, []);
}

/**
 * The state of automatic backup and what the learner can do with it. `choose` and `backUpNow`
 * resolve to what happened so the page can say so; `choose` resolves to `cancelled` when the folder
 * picker was closed.
 */
export function useAutoBackup(): {
	state: AutoBackupState;
	choose: (title: string) => Promise<BackupOutcome | "cancelled">;
	backUpNow: () => Promise<BackupOutcome>;
	stop: () => Promise<void>;
} {
	const supported = capabilities().desktopApp;
	const [state, setState] = useState<AutoBackupState>(
		supported ? { kind: "loading" } : { kind: "unsupported" },
	);

	const refresh = useCallback(async () => {
		if (!supported) return;
		try {
			const folder = await backupFolder().folder();
			if (folder === null) return setState({ kind: "off" });
			try {
				const backups = await backupFolder().list();
				setState({ kind: "on", folder, backups, problem: null });
			} catch (error) {
				setState({ kind: "on", folder, backups: [], problem: problemOf(error) });
			}
		} catch {
			setState({ kind: "off" });
		}
	}, [supported]);

	useEffect(() => {
		void refresh();
	}, [refresh]);

	const choose = useCallback(
		async (title: string) => {
			try {
				const picked = await backupFolder().choose(title);
				if (picked === null) return "cancelled" as const;
				// Backing up at once shows that the folder works, and gives a first copy.
				const outcome = await runAutoBackup({ force: true });
				await refresh();
				return outcome;
			} catch (error) {
				await refresh();
				return { status: "problem", problem: problemOf(error) } as const;
			}
		},
		[refresh],
	);

	const backUpNow = useCallback(async () => {
		const outcome = await runAutoBackup({ force: true });
		await refresh();
		return outcome;
	}, [refresh]);

	const stop = useCallback(async () => {
		try {
			await backupFolder().clear();
		} finally {
			await refresh();
		}
	}, [refresh]);

	return { state, choose, backUpNow, stop };
}
