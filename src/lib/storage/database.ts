import { useSyncExternalStore } from "react";
import { historyCreated, writePreference } from "@/lib/preferences";
import { createLearningStore, type LearningStore } from "./learningStore";
import { migrate } from "./migrations";
import { migrations } from "./schema";
import type { SqlDriver } from "./sql";
import { openTauriSql } from "./tauriSql";

export type DatabaseStatus =
	| { state: "idle" }
	| { state: "opening" }
	| { state: "ready" }
	| { state: "unavailable"; reason: string };

function markCreated() {
	try {
		writePreference(historyCreated, true);
	} catch {
		/* Storage unavailable: the data page then shows no stats, nothing else changes. */
	}
}

/** How long individual answers are kept (12 months). */
export const RAW_RETENTION_MS = 365 * 24 * 60 * 60 * 1000;

let status: DatabaseStatus = { state: "idle" };
const listeners = new Set<() => void>();
let opening: Promise<LearningStore | null> | null = null;

function setStatus(next: DatabaseStatus) {
	status = next;
	for (const listener of listeners) listener();
}

/**
 * Opens the learning database once (creating and migrating it) and returns its store, or null
 * when that is not possible: the browser build has no database, and a file that cannot be opened
 * or migrated must never stop practice, so every failure ends here as a status, not an exception.
 */
export function openLearningStore(
	open: () => Promise<SqlDriver> = openTauriSql,
): Promise<LearningStore | null> {
	opening ??= (async () => {
		setStatus({ state: "opening" });
		try {
			const driver = await open();
			await migrate(driver, migrations);
			const store = createLearningStore(driver);
			// Raw answers are kept for 12 months; the daily totals stay. Best effort.
			markCreated();
			await store.purgeAttemptsBefore(Date.now() - RAW_RETENTION_MS).catch(() => 0);
			setStatus({ state: "ready" });
			return store;
		} catch (error) {
			setStatus({
				state: "unavailable",
				reason: error instanceof Error ? error.message : String(error),
			});
			return null;
		}
	})();
	return opening;
}

/** Marks the database unusable after writes keep failing. */
export function reportDatabaseFailure(error: unknown) {
	setStatus({
		state: "unavailable",
		reason: error instanceof Error ? error.message : String(error),
	});
}

export const databaseStatus = () => status;

export function useDatabaseStatus(): DatabaseStatus {
	return useSyncExternalStore(
		(notify) => {
			listeners.add(notify);
			return () => listeners.delete(notify);
		},
		() => status,
		() => ({ state: "idle" }) as DatabaseStatus,
	);
}

/** Forgets the open database (tests). */
export function resetDatabaseForTests() {
	opening = null;
	setStatus({ state: "idle" });
}
