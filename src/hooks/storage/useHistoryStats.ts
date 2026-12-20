import { useCallback, useEffect, useState } from "react";
import { historyCreated, recordHistory, usePreference } from "@/lib/core/preferences";
import { capabilities } from "@/lib/platform/platform";
import { backupFiles } from "@/lib/storage/backupFile";
import { notifyLearningDataChanged } from "@/lib/storage/changes";
import {
	type DatabaseProblem,
	openLearningStore,
	readRecoverable,
	resetDatabase,
	retryDatabase,
	useDatabaseStatus,
} from "@/lib/storage/database";
import { saveExport } from "@/lib/storage/exportFile";
import type { LearningCounts } from "@/lib/storage/learningStore";

/**
 * What the data page knows about the history database: `unsupported` (browser), `empty` (history
 * is off and no database was ever created), `loading`, `unavailable` (with the problem and a
 * reason text), or `ready` with the row counts, the file size in bytes and `since`, the time in
 * epoch milliseconds of the oldest recorded answer (null if there is none).
 */
export type HistoryStats =
	| { state: "unsupported" }
	| { state: "empty" }
	| { state: "loading" }
	| { state: "unavailable"; problem: DatabaseProblem; reason: string }
	| { state: "ready"; counts: LearningCounts; sizeBytes: number; since: number | null };

/**
 * `done` when everything was deleted; `progress-only` when only the practice progress was reset
 * because the history could not be cleared.
 */
export type DeleteResult = "done" | "progress-only";
/**
 * How saving an export ended: written to the chosen file, the learner cancelled the save dialog,
 * or it failed.
 */
export type ExportResult = "saved" | "cancelled" | "failed";
/**
 * As `ExportResult`, plus `partial` (saved, but some of the damaged file could not be read) and
 * `nothing` (no readable rows, so nothing was saved).
 */
export type RecoverResult = ExportResult | "partial" | "nothing";

/**
 * What the history database holds, for the data page, and the actions on it. It only opens the
 * database when history is on or a database was created before, so looking at the page never
 * creates one.
 */
export function useHistoryStats(): {
	stats: HistoryStats;
	/**
	 * Deletes the practice algorithm's progress (`resetProgress`) and, if there is one, the history
	 * database. `progress-only` means the history could not be cleared (damaged or unreadable file).
	 */
	deleteAll: (resetProgress: () => void) => Promise<DeleteResult>;
	exportAll: () => Promise<ExportResult>;
	/** Closes and reopens the file. True if it is usable afterwards. */
	retry: () => Promise<boolean>;
	/** Saves whatever a damaged file still yields. */
	exportRecoverable: () => Promise<RecoverResult>;
	/** Deletes the damaged files and starts an empty history. True on success. */
	startNew: () => Promise<boolean>;
	/** Reads the counts again (after a restore). */
	refresh: () => void;
} {
	const supported = capabilities().history;
	const [recording] = usePreference(recordHistory);
	const [created] = usePreference(historyCreated);
	const database = useDatabaseStatus();
	const broken = database.state === "unavailable";
	const [stats, setStats] = useState<HistoryStats>(
		supported ? { state: "loading" } : { state: "unsupported" },
	);
	const [tick, setTick] = useState(0);
	const refresh = useCallback(() => setTick((value) => value + 1), []);

	// `tick` re-runs the read after an action.
	// biome-ignore lint/correctness/useExhaustiveDependencies: tick is the refresh trigger
	useEffect(() => {
		if (!supported) return;
		if (!recording && !created && !broken) {
			setStats({ state: "empty" });
			return;
		}
		let cancelled = false;
		(async () => {
			const store = await openLearningStore();
			if (cancelled) return;
			if (!store) {
				const now = database;
				setStats(
					now.state === "unavailable"
						? { state: "unavailable", problem: now.problem, reason: now.reason }
						: { state: "unavailable", problem: "unreachable", reason: "" },
				);
				return;
			}
			const [counts, sizeBytes, since] = await Promise.all([
				store.counts(),
				store.sizeBytes(),
				store.historyStartedAt(),
			]);
			if (!cancelled) setStats({ state: "ready", counts, sizeBytes, since });
		})().catch(() => {
			if (!cancelled) setStats({ state: "unavailable", problem: "failed", reason: "" });
		});
		return () => {
			cancelled = true;
		};
	}, [supported, recording, created, broken, tick]);

	const deleteAll = useCallback(
		async (resetProgress: () => void): Promise<DeleteResult> => {
			// The practice algorithm's progress lives in local storage in every build.
			resetProgress();
			// The database is only touched if there is one: looking or deleting never creates a file.
			if (!supported || (!recording && !created && !broken)) return "done";
			try {
				const store = await openLearningStore();
				if (!store) return "progress-only";
				await store.deleteAll();
				// The copy a restore saved holds that history too, so it goes with it.
				await backupFiles()
					.removeSafetyCopy()
					.catch(() => undefined);
				refresh();
				return "done";
			} catch {
				return "progress-only";
			} finally {
				// Whatever happened, what a page shows may have changed.
				notifyLearningDataChanged();
			}
		},
		[supported, recording, created, broken, refresh],
	);

	const exportAll = useCallback(async (): Promise<ExportResult> => {
		try {
			const store = await openLearningStore();
			if (!store) return "failed";
			return await saveExport(await store.exportAll());
		} catch {
			return "failed";
		}
	}, []);

	const retry = useCallback(async () => {
		const store = await retryDatabase();
		refresh();
		return store !== null;
	}, [refresh]);

	const exportRecoverable = useCallback(async (): Promise<RecoverResult> => {
		try {
			const found = await readRecoverable();
			if (!found) return "nothing";
			const { data, unreadable } = found;
			const hasRows =
				data.sessions.length +
					data.attempts.length +
					data.dailyTotals.length +
					data.baselines.length >
				0;
			if (!hasRows) return "nothing";
			const result = await saveExport(data);
			return result === "saved" && unreadable.length > 0 ? "partial" : result;
		} catch {
			return "failed";
		}
	}, []);

	const startNew = useCallback(async () => {
		const ok = await resetDatabase();
		refresh();
		notifyLearningDataChanged();
		return ok;
	}, [refresh]);

	return { stats, deleteAll, exportAll, retry, exportRecoverable, startNew, refresh };
}
