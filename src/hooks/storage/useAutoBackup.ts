import { useCallback, useEffect, useState } from "react";
import { backupPrompt, readPreference, writePreference } from "@/lib/core/preferences";
import { capabilities } from "@/lib/platform/platform";
import {
	type BackupListing,
	type BackupOutcome,
	type BackupProblem,
	backupFolder,
	type ChooseResult,
	chooseBackupFolder,
	problemOf,
	type RecheckResult,
	recheckBackupFolder,
	runAutoBackup,
	scheduleAutoBackup,
} from "@/lib/storage/autoBackup";
import { ignoreForever } from "@/lib/storage/backupPrompt";

/**
 * What Privacy and data shows about automatic backup: `unsupported` (not the desktop or Android app),
 * `loading`, `off` (no folder chosen), or `on` with the folder, the backups found in it (newest
 * first) and the problem reaching it, if any.
 */
export type AutoBackupState =
	| { kind: "unsupported" }
	| { kind: "loading" }
	| { kind: "off" }
	| { kind: "on"; folder: string; backups: BackupListing[]; problem: BackupProblem | null };

/**
 * Starts the checks that make backups while the app runs: one shortly after launch, then
 * every few hours. Does nothing until a folder is chosen, and nothing outside the desktop and Android apps.
 */
export function useAutoBackupSchedule(): void {
	useEffect(() => {
		if (!capabilities().autoBackup) return;
		return scheduleAutoBackup(() => void runAutoBackup());
	}, []);
}

/**
 * The state of automatic backup and what the learner can do with it. `choose` resolves to what
 * choosing led to (see `chooseBackupFolder`: cancelled, an offer to restore, or the first backup) and
 * `backUpNow` to what happened, so the page can say so.
 */
export function useAutoBackup(): {
	state: AutoBackupState;
	choose: (title: string) => Promise<ChooseResult>;
	backUpNow: () => Promise<BackupOutcome>;
	stop: () => Promise<void>;
	/** Tries a folder the system refused again (see `recheckBackupFolder`) and refreshes the state. */
	recheck: () => Promise<RecheckResult>;
} {
	const supported = capabilities().autoBackup;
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
			const result = await chooseBackupFolder(title);
			await refresh();
			return result;
		},
		[refresh],
	);

	const backUpNow = useCallback(async () => {
		const outcome = await runAutoBackup({ force: true });
		await refresh();
		// The folder lists fine but would not take the file: the page keeps the problem for its button.
		if (outcome.status === "problem") {
			setState((now) => (now.kind === "on" ? { ...now, problem: outcome.problem } : now));
		}
		return outcome;
	}, [refresh]);

	const stop = useCallback(async () => {
		try {
			await backupFolder().clear();
			// Stopping on purpose is an answer: the "Back up your data?" question does not return.
			writePreference(backupPrompt, ignoreForever(readPreference(backupPrompt)));
		} finally {
			await refresh();
		}
	}, [refresh]);

	const recheck = useCallback(async () => {
		const result = await recheckBackupFolder();
		await refresh();
		return result;
	}, [refresh]);

	return { state, choose, backUpNow, stop, recheck };
}
