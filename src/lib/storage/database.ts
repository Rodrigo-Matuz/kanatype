import { useSyncExternalStore } from "react";
import { historyCreated, writePreference } from "@/lib/core/preferences";
import { type DatabaseFiles, tauriDatabaseFiles } from "./databaseFiles";
import { createLearningStore, type LearningExport, type LearningStore } from "./learningStore";
import { MigrationError, migrate } from "./migrations";
import { migrations } from "./schema";
import type { SqlDriver } from "./sql";
import { openTauriSql } from "./tauriSql";

/**
 * Why the database is not usable, which decides what the data page offers:
 * - `newer`: written by a newer KanaType. Left alone; update the app.
 * - `corrupt`: the file is damaged. Export what can be read, or start a new history.
 * - `failed`: an upgrade step failed and was rolled back, or writes keep failing.
 * - `unreachable`: it cannot be opened right now (in use, no permission, no space). Try again.
 */
export type DatabaseProblem = "newer" | "corrupt" | "failed" | "unreachable";

/**
 * Where the history database stands, read with `databaseStatus` or `useDatabaseStatus`: not opened
 * yet, opening, ready, or unavailable with its `DatabaseProblem` and the error's message (cut to
 * 300 characters).
 */
export type DatabaseStatus =
	| { state: "idle" }
	| { state: "opening" }
	| { state: "ready" }
	| { state: "unavailable"; problem: DatabaseProblem; reason: string };

const CORRUPT =
	/malformed|not a database|disk image|corrupt|database is damaged|SQLITE_NOTADB|SQLITE_CORRUPT/i;

/**
 * Sorts an error into a `DatabaseProblem`: a migration error of kind `newer` is `newer`; a
 * message that looks like file damage is `corrupt`; any other migration error is `failed`;
 * everything else is `unreachable`.
 */
export function classifyDatabaseError(error: unknown): DatabaseProblem {
	if (error instanceof MigrationError && error.kind === "newer") return "newer";
	const message = error instanceof Error ? error.message : String(error);
	if (CORRUPT.test(message)) return "corrupt";
	if (error instanceof MigrationError) return "failed";
	return "unreachable";
}

/** The `unavailable` status for an error, with its message cut to 300 characters. */
function unavailable(error: unknown): DatabaseStatus {
	const reason = (error instanceof Error ? error.message : String(error)).slice(0, 300);
	return { state: "unavailable", problem: classifyDatabaseError(error), reason };
}

/**
 * Remembers in the preferences that the history database exists. A failure to write the
 * preference is ignored.
 */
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
/** The open connection, kept even when the file is unusable, so it can be read for a recovery export. */
let connection: SqlDriver | null = null;
let opener: () => Promise<SqlDriver> = openTauriSql;
let databaseFiles: DatabaseFiles = tauriDatabaseFiles;

/** Replaces the status and calls every subscribed listener. */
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
	open: () => Promise<SqlDriver> = opener,
): Promise<LearningStore | null> {
	opener = open;
	opening ??= (async () => {
		setStatus({ state: "opening" });
		try {
			connection = await open();
			await migrate(connection, migrations);
			const store = createLearningStore(connection);
			markCreated();
			// Raw answers are kept for 12 months; the daily totals stay. Best effort.
			await store.purgeAttemptsBefore(Date.now() - RAW_RETENTION_MS).catch(() => 0);
			await store.purgeCardReviewsBefore(Date.now() - RAW_RETENTION_MS).catch(() => 0);
			setStatus({ state: "ready" });
			return store;
		} catch (error) {
			setStatus(unavailable(error));
			return null;
		}
	})();
	return opening;
}

/** Marks the database unusable after writes keep failing. */
export function reportDatabaseFailure(error: unknown) {
	setStatus(unavailable(error));
}

/** Closes the connection and forgets it: the next open starts from the file. */
export async function closeDatabase() {
	const old = connection;
	connection = null;
	opening = null;
	await old?.close().catch(() => undefined);
}

/** Closes the connection and opens the file again, from scratch. */
export async function retryDatabase(): Promise<LearningStore | null> {
	await closeDatabase();
	return openLearningStore();
}

/**
 * For a damaged file: everything that can still be read, with the unreadable parts named. Works
 * on the existing connection, or opens one just for reading (without creating or changing
 * anything).
 */
export async function readRecoverable(): Promise<{
	data: LearningExport;
	unreadable: string[];
} | null> {
	try {
		connection ??= await opener();
		return await createLearningStore(connection).exportReadable();
	} catch {
		return null;
	}
}

/**
 * Starts a new history: closes the connection, deletes the database files and opens a fresh one.
 * Returns false if the files could not be deleted, leaving everything as it was.
 */
export async function resetDatabase(files: DatabaseFiles = databaseFiles): Promise<boolean> {
	await closeDatabase();
	try {
		await files.removeAll();
	} catch {
		await openLearningStore();
		return false;
	}
	return (await openLearningStore()) !== null;
}

/**
 * The current status, read when called; use `useDatabaseStatus` to follow changes in a
 * component.
 */
export const databaseStatus = () => status;

/**
 * The current status as React state, re-rendering when it changes. The server-side snapshot is
 * `idle`.
 */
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

/** Replaces how the files are deleted (tests). */
export function setDatabaseFilesForTests(files: DatabaseFiles) {
	databaseFiles = files;
}

/** Forgets the open database (tests). */
export function resetDatabaseForTests() {
	opening = null;
	connection = null;
	opener = openTauriSql;
	databaseFiles = tauriDatabaseFiles;
	setStatus({ state: "idle" });
}
