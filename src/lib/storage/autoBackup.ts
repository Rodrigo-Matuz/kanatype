import { invoke } from "@tauri-apps/api/core";
import { capabilities } from "@/lib/platform/platform";
import { openLearningStore } from "./database";
import { serializeExport } from "./exportFile";
import type { LearningExport } from "./learningStore";

/** A new backup is made when the newest one is at least this old: 3 days. */
export const BACKUP_EVERY_MS = 3 * 24 * 60 * 60 * 1000;

/** How many backups stay in the folder; the oldest ones beyond this are deleted. */
export const BACKUPS_KEPT = 5;

/** How often a running app checks whether a backup is due: every 6 hours. */
export const CHECK_EVERY_MS = 6 * 60 * 60 * 1000;

/** How long after launch the first check waits, so it never competes with starting up. */
export const FIRST_CHECK_MS = 20_000;

const PREFIX = "kanatype-backup-";
const SUFFIX = "Z.json";
const STAMP = /^(\d{4})-(\d{2})-(\d{2})T(\d{2})(\d{2})(\d{2})$/;

/**
 * `kanatype-backup-2026-12-19T203015Z.json`: the time in UTC, so names sort by time, never contain
 * a character Windows refuses, and do not change when the learner moves between time zones.
 */
export function backupFileName(at: number): string {
	const iso = new Date(at).toISOString(); // 2026-12-19T20:30:15.000Z
	return `${PREFIX}${iso.slice(0, 10)}T${iso.slice(11, 19).replace(/:/g, "")}${SUFFIX}`;
}

/** The time a backup was made, read from its file name (epoch ms), or null if it is not one of ours. */
export function backupTime(name: string): number | null {
	if (!name.startsWith(PREFIX) || !name.endsWith(SUFFIX)) return null;
	const match = STAMP.exec(name.slice(PREFIX.length, name.length - SUFFIX.length));
	if (!match) return null;
	const [, y, mo, d, h, mi, s] = match.map(Number);
	const at = Date.UTC(y, mo - 1, d, h, mi, s);
	// Reject a stamp the calendar does not have (month 13, February 30).
	return backupFileName(at) === name ? at : null;
}

/** When the newest backup among `names` was made, or null when there is none. */
export function newestBackupAt(names: readonly string[]): number | null {
	const times = names.map(backupTime).filter((time): time is number => time !== null);
	return times.length ? Math.max(...times) : null;
}

/**
 * Whether a backup should be made now: there is none yet, the newest is `every` old or older, or
 * it is dated in the future (the clock was set back, and waiting for it would skip backups).
 */
export function isDue(newest: number | null, now: number, every = BACKUP_EVERY_MS): boolean {
	return newest === null || newest > now || now - newest >= every;
}

/**
 * The backups to delete so that only the newest `keep` remain. Files that are not backups of ours
 * are never listed: a name this does not recognise is left alone.
 */
export function backupsToRemove(names: readonly string[], keep = BACKUPS_KEPT): string[] {
	return names
		.map((name) => ({ name, at: backupTime(name) }))
		.filter((entry): entry is { name: string; at: number } => entry.at !== null)
		.sort((a, b) => b.at - a.at)
		.slice(keep)
		.map((entry) => entry.name);
}

/** Whether an export holds nothing at all: no texts, no cards and no history. */
export function isEmptyExport(data: LearningExport): boolean {
	return (
		data.texts.length === 0 &&
		data.cards.length === 0 &&
		data.sessions.length === 0 &&
		data.attempts.length === 0 &&
		data.dailyTotals.length === 0 &&
		data.baselines.length === 0 &&
		data.textChallenges.length === 0 &&
		data.cardReviews.length === 0
	);
}

/** The name of the newest backup among `names`, or null when there is none. */
export function newestBackupName(names: readonly string[]): string | null {
	let best: { name: string; at: number } | null = null;
	for (const name of names) {
		const at = backupTime(name);
		if (at !== null && (best === null || at > best.at)) best = { name, at };
	}
	return best?.name ?? null;
}

/** A backup file in the folder, as the native side lists it. */
export type BackupListing = { name: string; size: number; modifiedMs: number };

/** Why a backup call failed, in terms the page has a sentence for. */
export type BackupProblem = "no-folder" | "folder-missing" | "not-writable" | "failed";

/** The problem a native error stands for; anything not recognised is `failed`. */
export function problemOf(error: unknown): BackupProblem {
	const text = typeof error === "string" ? error : error instanceof Error ? error.message : "";
	for (const known of ["no-folder", "folder-missing", "not-writable"] as const) {
		if (text === known) return known;
	}
	return "failed";
}

/**
 * The backup folder, reached through the native side. The webview never names a path: the folder
 * is picked and remembered natively, and only files named like our backups can be written, read or
 * deleted in it. `tauriBackupFolder` is the real one; tests use `setBackupFolderForTests`.
 */
export interface BackupFolder {
	/** The chosen folder's path, or null when automatic backup is off. */
	folder(): Promise<string | null>;
	/** Opens the folder picker (titled `title`) and remembers the choice; null if cancelled. */
	choose(title: string): Promise<string | null>;
	/** Forgets the folder. Existing backups stay where they are. */
	clear(): Promise<void>;
	/** The backups in the folder, newest first. Rejects with a `BackupProblem` code. */
	list(): Promise<BackupListing[]>;
	/** Saves a backup under `name` (see `backupFileName`). */
	write(name: string, contents: string): Promise<void>;
	/** Deletes a backup. */
	remove(name: string): Promise<void>;
	/** The text of a backup. */
	read(name: string): Promise<string>;
	/** The folder that refused a file when it was picked (not a backup folder yet), or null. Desktop only. */
	pending(): Promise<string | null>;
	/**
	 * Tries the refused folder (or the chosen one) again; a refused one becomes the backup folder when it
	 * now takes files. Resolves to its path, rejects with a `BackupProblem` code (`not-writable` while
	 * the system still refuses). Desktop only.
	 */
	recheck(): Promise<string>;
	/** The path of this program, to name it in the system's security settings. Desktop only. */
	program(): Promise<string | null>;
}

/** On the desktop: the `backup_*` commands in `src-tauri/src/backup`. */
export const tauriBackupFolder: BackupFolder = {
	folder: () => invoke<string | null>("backup_folder"),
	choose: (title) => invoke<string | null>("backup_choose_folder", { title }),
	clear: () => invoke<void>("backup_clear_folder"),
	list: () => invoke<BackupListing[]>("backup_list"),
	write: (name, contents) => invoke<void>("backup_write", { name, contents }),
	remove: (name) => invoke<void>("backup_remove", { name }),
	read: (name) => invoke<string>("backup_read", { name }),
	pending: () => invoke<string | null>("backup_pending_folder"),
	recheck: () => invoke<string>("backup_recheck_folder"),
	program: () => invoke<string | null>("backup_program_path"),
};

/** One call of the Kotlin `android-backup` plugin (gen/android/.../BackupFolderPlugin.kt). */
const android = <T>(command: string, args?: Record<string, unknown>) =>
	invoke<T>(`plugin:android-backup|${command}`, args);

/**
 * On Android: Android's own folder picker and a persisted permission to that one folder, through the
 * `android-backup` plugin. The plugin rejects with the same short codes as the desktop commands, and
 * only handles files named like our backups. The picker has no title to set, so `choose` ignores it.
 */
export const androidBackupFolder: BackupFolder = {
	// A missing `value` (an object that dropped a null) means no folder, like null.
	folder: async () => (await android<{ value?: string | null }>("folder")).value ?? null,
	choose: async () => (await android<{ value?: string | null }>("choose")).value ?? null,
	clear: () => android<void>("clear"),
	list: async () => (await android<{ files: BackupListing[] }>("list")).files,
	write: (name, contents) => android<void>("write", { name, contents }),
	remove: (name) => android<void>("remove", { name }),
	read: async (name) => (await android<{ value: string }>("read", { name })).value,
	// Android keeps a permission to the folder the system picker gave; nothing to allow or recheck.
	pending: async () => null,
	recheck: () => Promise.reject("failed"),
	program: async () => null,
};

let replaced: BackupFolder | null = null;

/** The backup folder in use: Android's or the desktop's by platform, unless replaced for tests. */
export const backupFolder = (): BackupFolder =>
	replaced ?? (capabilities().androidApp ? androidBackupFolder : tauriBackupFolder);

/** Replaces the backup folder (tests); null puts the native one back. */
export function setBackupFolderForTests(replacement: BackupFolder | null) {
	replaced = replacement;
}

/**
 * What a call to `runAutoBackup` did: `off` (no folder chosen), `current` (the newest backup is
 * recent enough; `last` is its time), `nothing` (there is nothing stored to back up), `saved`
 * (written; `removed` old backups were deleted), or `problem`.
 */
export type BackupOutcome =
	| { status: "off" }
	| { status: "current"; last: number }
	| { status: "nothing" }
	| { status: "saved"; name: string; at: number; removed: number }
	| { status: "problem"; problem: BackupProblem };

/** What `runAutoBackup` needs; every part has a real default. */
export type RunDeps = {
	folder?: BackupFolder;
	/** Reads everything stored, or null when the database cannot be used. */
	exportData?: () => Promise<LearningExport | null>;
	now?: () => number;
	/** Back up even if the newest backup is recent (the learner asked, or just chose the folder). */
	force?: boolean;
};

/** Everything stored, as an export, or null when the database cannot be opened. */
async function exportStored(): Promise<LearningExport | null> {
	const store = await openLearningStore();
	return store ? store.exportAll() : null;
}

/**
 * Whether anything is stored that a backup would hold: texts, cards or any history. False when the
 * database cannot be opened (there is nothing the app could lose that it can see).
 */
export async function hasStoredData(): Promise<boolean> {
	try {
		const store = await openLearningStore();
		if (!store) return false;
		const [counts, cards, texts] = await Promise.all([
			store.counts(),
			store.cards.count(),
			store.texts.list(),
		]);
		const history =
			counts.sessions +
			counts.attempts +
			counts.days +
			counts.baselines +
			counts.challenges +
			counts.cardReviews;
		return texts.length > 0 || cards > 0 || history > 0;
	} catch {
		return false;
	}
}

let running: Promise<BackupOutcome> | null = null;

/**
 * Makes a backup in the chosen folder if one is due (or `force`), then deletes the oldest beyond
 * `BACKUPS_KEPT`. Never throws: every failure is an outcome. Nothing is written when no folder is
 * chosen or when there is nothing stored, and nothing is deleted unless the new backup was written,
 * so a failing disk cannot cost older backups. Two calls at once share one run.
 */
export function runAutoBackup(deps: RunDeps = {}): Promise<BackupOutcome> {
	running ??= backUp(deps).finally(() => {
		running = null;
	});
	return running;
}

/** The work of `runAutoBackup`: decides, writes, prunes, and turns every failure into an outcome. */
async function backUp(deps: RunDeps): Promise<BackupOutcome> {
	const target = deps.folder ?? backupFolder();
	const now = deps.now ?? Date.now;
	try {
		if ((await target.folder()) === null) return { status: "off" };
		const names = (await target.list()).map((file) => file.name);
		const newest = newestBackupAt(names);
		if (!deps.force && !isDue(newest, now())) return { status: "current", last: newest ?? 0 };
		const data = await (deps.exportData ?? exportStored)();
		if (!data) return { status: "problem", problem: "failed" };
		if (isEmptyExport(data)) return { status: "nothing" };
		const at = now();
		const name = backupFileName(at);
		await target.write(name, serializeExport(data));
		let removed = 0;
		for (const old of backupsToRemove([...names.filter((n) => n !== name), name])) {
			try {
				await target.remove(old);
				removed += 1;
			} catch {
				// An old copy that cannot be deleted is left; the new backup is already safe.
			}
		}
		return { status: "saved", name, at, removed };
	} catch (error) {
		return { status: "problem", problem: problemOf(error) };
	}
}

/** The timers `scheduleAutoBackup` uses; tests pass fakes. */
export type Timers = {
	setTimeout: (run: () => void, ms: number) => unknown;
	setInterval: (run: () => void, ms: number) => unknown;
	clearTimeout: (id: unknown) => void;
	clearInterval: (id: unknown) => void;
};

/**
 * Runs `run` once `first` ms from now and then every `every` ms, until the returned function is
 * called. `run` is not awaited and must handle its own failures (`runAutoBackup` does).
 */
export function scheduleAutoBackup(
	run: () => void,
	{ first = FIRST_CHECK_MS, every = CHECK_EVERY_MS } = {},
	timers: Timers = globalThis as unknown as Timers,
): () => void {
	const once = timers.setTimeout(run, first);
	const repeat = timers.setInterval(run, every);
	return () => {
		timers.clearTimeout(once);
		timers.clearInterval(repeat);
	};
}

/**
 * What choosing a backup folder led to: `cancelled` (the picker was closed), `restore-offer` (the
 * folder already holds backups and nothing is stored here yet, so the newest, `name`, can be
 * offered for restoring; nothing was written), `no-permission` (the system refused a file in the
 * picked folder, as Windows' Controlled folder access does: the folder is kept to try again, see
 * `recheckBackupFolder`), or `done` with the first backup's outcome.
 */
export type ChooseResult =
	| { status: "cancelled" }
	| { status: "no-permission" }
	| { status: "restore-offer"; name: string }
	| { status: "done"; outcome: BackupOutcome };

/**
 * Opens the folder picker and, once a folder is picked, either offers to restore its newest backup
 * (a new or reinstalled app, nothing stored yet) or makes the first backup at once, which shows
 * that the folder works. Never throws: a failure is `done` with a `problem` outcome, except a
 * folder the system will not let KanaType write in, which is `no-permission`.
 */
export async function chooseBackupFolder(
	title: string,
	deps: ChooseDeps = {},
): Promise<ChooseResult> {
	const target = deps.folder ?? backupFolder();
	try {
		if ((await target.choose(title)) === null) return { status: "cancelled" };
	} catch (error) {
		const problem = problemOf(error);
		if (problem === "not-writable") return { status: "no-permission" };
		return { status: "done", outcome: { status: "problem", problem } };
	}
	return finishChoosing(target, deps);
}

/** What `chooseBackupFolder` and `recheckBackupFolder` can be given (tests pass fakes). */
type ChooseDeps = {
	folder?: BackupFolder;
	hasData?: () => Promise<boolean>;
	run?: typeof runAutoBackup;
};

/** What happens once a folder is chosen: the restore offer, or the first backup. Never throws. */
async function finishChoosing(target: BackupFolder, deps: ChooseDeps): Promise<ChooseResult> {
	try {
		const newest = newestBackupName((await target.list()).map((file) => file.name));
		if (newest !== null && !(await (deps.hasData ?? hasStoredData)())) {
			return { status: "restore-offer", name: newest };
		}
		const run = deps.run ?? runAutoBackup;
		return { status: "done", outcome: await run({ folder: target, force: true }) };
	} catch (error) {
		return { status: "done", outcome: { status: "problem", problem: problemOf(error) } };
	}
}

/**
 * What trying a refused folder again led to: `blocked` (the system still refuses, nothing changed),
 * or `done` with what choosing the folder leads to now (see `ChooseResult`).
 */
export type RecheckResult = { status: "blocked" } | { status: "done"; result: ChooseResult };

/**
 * Tries the folder that refused a file again, after the learner has allowed KanaType to write there.
 * Once it takes files it becomes the backup folder and the choosing carries on as if it had worked the
 * first time (the restore offer, or the first backup). Never throws.
 */
export async function recheckBackupFolder(deps: ChooseDeps = {}): Promise<RecheckResult> {
	const target = deps.folder ?? backupFolder();
	try {
		await target.recheck();
	} catch (error) {
		const problem = problemOf(error);
		if (problem === "not-writable") return { status: "blocked" };
		return {
			status: "done",
			result: { status: "done", outcome: { status: "problem", problem } },
		};
	}
	return { status: "done", result: await finishChoosing(target, deps) };
}
