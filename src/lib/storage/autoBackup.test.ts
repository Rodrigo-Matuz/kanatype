import { expect, test } from "bun:test";
import { installFakeTauri } from "@/testing/fakeTauri";
import {
	androidBackupFolder,
	BACKUP_EVERY_MS,
	BACKUPS_KEPT,
	type BackupFolder,
	type BackupListing,
	backupFileName,
	backupFolder,
	backupsToRemove,
	backupTime,
	chooseBackupFolder,
	hasStoredData,
	isDue,
	isEmptyExport,
	newestBackupAt,
	newestBackupName,
	problemOf,
	recheckBackupFolder,
	runAutoBackup,
	scheduleAutoBackup,
	tauriBackupFolder,
} from "./autoBackup";
import type { LearningExport } from "./learningStore";

const DAY = 24 * 60 * 60 * 1000;
const T0 = Date.UTC(2026, 11, 19, 20, 30, 15);

function emptyExport(): LearningExport {
	return {
		app: "KanaType",
		kind: "learning-data",
		schemaVersion: 4,
		exportedAt: T0,
		meta: {},
		sessions: [],
		attempts: [],
		dailyTotals: [],
		baselines: [],
		textChallenges: [],
		cardReviews: [],
		texts: [],
		cards: [],
	};
}

function withTexts(): LearningExport {
	return { ...emptyExport(), texts: [{ id: "t" } as never] };
}

/** A folder held in memory, with switches for the failures a real one can have. */
function memoryFolder(initial: string[] = [], chosen: string | null = "C:/backups") {
	const files = new Map(initial.map((name) => [name, "{}"]));
	const fail = {
		list: null as string | null,
		write: null as string | null,
		remove: new Set<string>(),
	};
	const folder: BackupFolder = {
		async folder() {
			return chosen;
		},
		async choose() {
			return chosen;
		},
		async clear() {},
		async pending() {
			return null;
		},
		async recheck() {
			return chosen ?? "";
		},
		async program() {
			return null;
		},
		async list(): Promise<BackupListing[]> {
			if (fail.list) throw fail.list;
			return [...files.keys()]
				.sort()
				.reverse()
				.map((name) => ({ name, size: 2, modifiedMs: 0 }));
		},
		async write(name, contents) {
			if (fail.write) throw fail.write;
			files.set(name, contents);
		},
		async remove(name) {
			if (fail.remove.has(name)) throw "io: denied";
			files.delete(name);
		},
		async read(name) {
			return files.get(name) ?? "";
		},
	};
	return { folder, files, fail };
}

const at = (daysAgo: number) => backupFileName(T0 - daysAgo * DAY);

test("a backup is named after its UTC time, and the name reads back to the same time", () => {
	expect(backupFileName(T0)).toBe("kanatype-backup-2026-12-19T203015Z.json");
	expect(backupTime("kanatype-backup-2026-12-19T203015Z.json")).toBe(T0);
	for (const time of [0, T0, Date.UTC(2030, 0, 1, 0, 0, 0), Date.UTC(2026, 1, 28, 23, 59, 59)]) {
		expect(backupTime(backupFileName(time))).toBe(time);
	}
});

test("a name that is not one of ours, or names a day the calendar lacks, has no time", () => {
	for (const name of [
		"",
		"notes.txt",
		"kanatype-history-2026-12-10.json",
		"kanatype-backup-2026-12-19T203015Z.json.tmp",
		"kanatype-backup-2026-13-19T203015Z.json",
		"kanatype-backup-2026-02-30T203015Z.json",
		"kanatype-backup-2026-12-19T253015Z.json",
		"kanatype-backup-2026-12-19T20301Z.json",
		"../kanatype-backup-2026-12-19T203015Z.json",
	]) {
		expect(backupTime(name)).toBeNull();
	}
});

test("the newest backup is the latest time, whatever the listing order", () => {
	expect(newestBackupAt([])).toBeNull();
	expect(newestBackupAt(["notes.txt"])).toBeNull();
	expect(newestBackupAt([at(5), at(1), "notes.txt", at(3)])).toBe(T0 - DAY);
});

test("a backup is due when there is none, or the newest is 3 days old or older, or from the future", () => {
	expect(isDue(null, T0)).toBe(true);
	expect(isDue(T0 - BACKUP_EVERY_MS + 1, T0)).toBe(false);
	expect(isDue(T0 - BACKUP_EVERY_MS, T0)).toBe(true);
	expect(isDue(T0 - 60_000, T0)).toBe(false);
	expect(isDue(T0 + DAY, T0)).toBe(true);
});

test("only the newest five are kept, and files that are not ours are never named", () => {
	const names = [at(0), at(1), at(2), at(3), at(4), at(5), at(6)];
	expect(BACKUPS_KEPT).toBe(5);
	expect(backupsToRemove(names)).toEqual([at(5), at(6)]);
	expect(backupsToRemove([...names].reverse())).toEqual([at(5), at(6)]);
	expect(backupsToRemove([...names, "notes.txt", "kanatype-history-2026-12-10.json"])).toEqual([
		at(5),
		at(6),
	]);
	expect(backupsToRemove(names.slice(0, 5))).toEqual([]);
	expect(backupsToRemove(names, 0)).toHaveLength(7);
});

test("an export is empty only when it holds no texts, cards or history of any kind", () => {
	expect(isEmptyExport(emptyExport())).toBe(true);
	expect(isEmptyExport(withTexts())).toBe(false);
	expect(isEmptyExport({ ...emptyExport(), cards: [{} as never] })).toBe(false);
	expect(isEmptyExport({ ...emptyExport(), attempts: [{} as never] })).toBe(false);
	expect(isEmptyExport({ ...emptyExport(), cardReviews: [{} as never] })).toBe(false);
	expect(isEmptyExport({ ...emptyExport(), baselines: [{} as never] })).toBe(false);
});

test("a native error becomes a problem the page has a sentence for", () => {
	expect(problemOf("no-folder")).toBe("no-folder");
	expect(problemOf("folder-missing")).toBe("folder-missing");
	expect(problemOf("not-writable")).toBe("not-writable");
	expect(problemOf("io: disk full")).toBe("failed");
	expect(problemOf(new Error("folder-missing"))).toBe("folder-missing");
	expect(problemOf(undefined)).toBe("failed");
});

test("with no folder chosen nothing is read or written", async () => {
	const { folder, files } = memoryFolder([], null);
	let exported = 0;
	const outcome = await runAutoBackup({
		folder,
		now: () => T0,
		exportData: async () => {
			exported += 1;
			return withTexts();
		},
	});
	expect(outcome).toEqual({ status: "off" });
	expect(exported).toBe(0);
	expect(files.size).toBe(0);
});

test("the first backup is written at once, under a name made from the time", async () => {
	const { folder, files } = memoryFolder();
	const outcome = await runAutoBackup({
		folder,
		now: () => T0,
		exportData: async () => withTexts(),
	});
	expect(outcome).toEqual({ status: "saved", name: backupFileName(T0), at: T0, removed: 0 });
	const text = files.get(backupFileName(T0)) ?? "";
	expect(JSON.parse(text).kind).toBe("learning-data");
	expect(JSON.parse(text).texts).toHaveLength(1);
});

test("a recent backup means nothing is done, and a forced run ignores it", async () => {
	const { folder, files } = memoryFolder([at(1)]);
	let exported = 0;
	const exportData = async () => {
		exported += 1;
		return withTexts();
	};
	expect(await runAutoBackup({ folder, now: () => T0, exportData })).toEqual({
		status: "current",
		last: T0 - DAY,
	});
	expect(exported).toBe(0);
	expect(files.size).toBe(1);
	const forced = await runAutoBackup({ folder, now: () => T0, exportData, force: true });
	expect(forced.status).toBe("saved");
	expect(files.size).toBe(2);
});

test("an old backup is replaced by a new one once it is 3 days old", async () => {
	const { folder, files } = memoryFolder([at(3)]);
	const outcome = await runAutoBackup({
		folder,
		now: () => T0,
		exportData: async () => withTexts(),
	});
	expect(outcome.status).toBe("saved");
	expect(files.size).toBe(2);
});

test("the sixth backup deletes the oldest, and only our own files", async () => {
	const { folder, files } = memoryFolder([at(15), at(12), at(9), at(6), at(3), "notes.txt"]);
	files.set("kanatype-history-2026-12-10.json", "{}");
	const outcome = await runAutoBackup({
		folder,
		now: () => T0,
		exportData: async () => withTexts(),
	});
	expect(outcome).toEqual({ status: "saved", name: backupFileName(T0), at: T0, removed: 1 });
	expect([...files.keys()].sort()).toEqual(
		[
			at(12),
			at(9),
			at(6),
			at(3),
			backupFileName(T0),
			"notes.txt",
			"kanatype-history-2026-12-10.json",
		].sort(),
	);
});

test("nothing is deleted when the new backup could not be written", async () => {
	const { folder, files, fail } = memoryFolder([at(15), at(12), at(9), at(6), at(3)]);
	fail.write = "io: disk full";
	const outcome = await runAutoBackup({
		folder,
		now: () => T0,
		exportData: async () => withTexts(),
	});
	expect(outcome).toEqual({ status: "problem", problem: "failed" });
	expect(files.size).toBe(5);
});

test("an old backup that cannot be deleted does not fail the run", async () => {
	const { folder, files, fail } = memoryFolder([at(15), at(12), at(9), at(6), at(3)]);
	fail.remove.add(at(15));
	const outcome = await runAutoBackup({
		folder,
		now: () => T0,
		exportData: async () => withTexts(),
	});
	expect(outcome.status).toBe("saved");
	expect(files.has(at(15))).toBe(true);
	expect(files.has(backupFileName(T0))).toBe(true);
});

test("with nothing stored no backup is made and none is deleted", async () => {
	const { folder, files } = memoryFolder([at(15), at(12), at(9), at(6), at(5)]);
	const outcome = await runAutoBackup({
		folder,
		now: () => T0,
		exportData: async () => emptyExport(),
	});
	expect(outcome).toEqual({ status: "nothing" });
	expect(files.size).toBe(5);
});

test("a folder that is gone, and a database that cannot be read, are problems, not exceptions", async () => {
	const gone = memoryFolder();
	gone.fail.list = "folder-missing";
	expect(
		await runAutoBackup({ folder: gone.folder, exportData: async () => withTexts() }),
	).toEqual({
		status: "problem",
		problem: "folder-missing",
	});
	const { folder } = memoryFolder();
	expect(await runAutoBackup({ folder, exportData: async () => null })).toEqual({
		status: "problem",
		problem: "failed",
	});
	expect(
		await runAutoBackup({
			folder,
			exportData: async () => {
				throw new Error("boom");
			},
		}),
	).toEqual({ status: "problem", problem: "failed" });
});

test("two runs at once make one backup", async () => {
	const { folder, files } = memoryFolder();
	let exported = 0;
	const exportData = async () => {
		exported += 1;
		await new Promise((resolve) => setTimeout(resolve, 5));
		return withTexts();
	};
	const [a, b] = await Promise.all([
		runAutoBackup({ folder, now: () => T0, exportData }),
		runAutoBackup({ folder, now: () => T0, exportData }),
	]);
	expect(a).toEqual(b);
	expect(exported).toBe(1);
	expect(files.size).toBe(1);
	// And the next run is a fresh one.
	expect((await runAutoBackup({ folder, now: () => T0, exportData })).status).toBe("current");
});

test("the native commands are called by name, with only a file name and its text", async () => {
	const fake = installFakeTauri({
		backup_folder: () => "C:/backups",
		backup_choose_folder: () => "C:/chosen",
		backup_pending_folder: () => "C:/refused",
		backup_recheck_folder: () => "C:/refused",
		backup_program_path: () => "C:/KanaType/kanatype.exe",
		backup_list: () => [
			{ name: "kanatype-backup-2026-12-19T203015Z.json", size: 3, modifiedMs: 1 },
		],
	});
	try {
		expect(await tauriBackupFolder.folder()).toBe("C:/backups");
		expect(await tauriBackupFolder.choose("Pick")).toBe("C:/chosen");
		expect(await tauriBackupFolder.list()).toHaveLength(1);
		await tauriBackupFolder.write("kanatype-backup-2026-12-19T203015Z.json", "{}");
		await tauriBackupFolder.remove("kanatype-backup-2026-12-19T203015Z.json");
		await tauriBackupFolder.read("kanatype-backup-2026-12-19T203015Z.json");
		await tauriBackupFolder.clear();
		// The permission window asks about the refused folder, tries it again and names this program.
		expect(await tauriBackupFolder.pending()).toBe("C:/refused");
		expect(await tauriBackupFolder.recheck()).toBe("C:/refused");
		expect(await tauriBackupFolder.program()).toBe("C:/KanaType/kanatype.exe");
		expect(fake.calls).toEqual([
			{ cmd: "backup_folder", args: {} },
			{ cmd: "backup_choose_folder", args: { title: "Pick" } },
			{ cmd: "backup_list", args: {} },
			{
				cmd: "backup_write",
				args: { name: "kanatype-backup-2026-12-19T203015Z.json", contents: "{}" },
			},
			{ cmd: "backup_remove", args: { name: "kanatype-backup-2026-12-19T203015Z.json" } },
			{ cmd: "backup_read", args: { name: "kanatype-backup-2026-12-19T203015Z.json" } },
			{ cmd: "backup_clear_folder", args: {} },
			{ cmd: "backup_pending_folder", args: {} },
			{ cmd: "backup_recheck_folder", args: {} },
			{ cmd: "backup_program_path", args: {} },
		]);
	} finally {
		fake.restore();
	}
});

test("trying a refused folder again: still refused changes nothing, allowed carries on as if it had worked", async () => {
	const refused = memoryFolder();
	refused.folder.recheck = async () => {
		throw "not-writable";
	};
	expect(await recheckBackupFolder({ folder: refused.folder })).toEqual({ status: "blocked" });
	expect(refused.files.size).toBe(0);
	// Allowed, with data stored: the first backup is made.
	const allowed = memoryFolder();
	const result = await recheckBackupFolder({
		folder: allowed.folder,
		hasData: async () => true,
		run: async (deps) => {
			await deps?.folder?.write(at(0), "{}");
			return { status: "saved", name: at(0), at: T0, removed: 0 };
		},
	});
	expect(result.status).toBe("done");
	expect(allowed.files.size).toBe(1);
	// Allowed, nothing stored, and the folder already holds backups: the restore is offered.
	const holds = memoryFolder([at(2)]);
	expect(await recheckBackupFolder({ folder: holds.folder, hasData: async () => false })).toEqual(
		{
			status: "done",
			result: { status: "restore-offer", name: at(2) },
		},
	);
	// Any other failure is reported as a problem, not as "still refused".
	const missing = memoryFolder();
	missing.folder.recheck = async () => {
		throw "folder-missing";
	};
	expect(await recheckBackupFolder({ folder: missing.folder })).toEqual({
		status: "done",
		result: { status: "done", outcome: { status: "problem", problem: "folder-missing" } },
	});
});

test("the check runs once soon after launch and then on a timer, until stopped", () => {
	const log: string[] = [];
	const timers = {
		setTimeout: (_run: () => void, ms: number) => {
			log.push(`timeout ${ms}`);
			return "t";
		},
		setInterval: (_run: () => void, ms: number) => {
			log.push(`interval ${ms}`);
			return "i";
		},
		clearTimeout: (id: unknown) => log.push(`clear ${id}`),
		clearInterval: (id: unknown) => log.push(`clear ${id}`),
	};
	const stop = scheduleAutoBackup(() => {}, { first: 5, every: 50 }, timers);
	expect(log).toEqual(["timeout 5", "interval 50"]);
	stop();
	expect(log.slice(2)).toEqual(["clear t", "clear i"]);
});

test("the newest backup's name is found among other files", () => {
	expect(newestBackupName([])).toBeNull();
	expect(newestBackupName(["notes.txt"])).toBeNull();
	expect(newestBackupName([at(5), at(1), "notes.txt", at(3)])).toBe(at(1));
});

test("choosing a folder that holds backups, with nothing stored here, offers the newest and writes nothing", async () => {
	const { folder, files } = memoryFolder([at(9), at(2)]);
	const result = await chooseBackupFolder("Pick", { folder, hasData: async () => false });
	expect(result).toEqual({ status: "restore-offer", name: at(2) });
	expect(files.size).toBe(2);
});

test("choosing a folder when data is already stored makes the first backup at once, even with old ones there", async () => {
	const { folder, files } = memoryFolder([at(1)]);
	let forced: boolean | undefined;
	const result = await chooseBackupFolder("Pick", {
		folder,
		hasData: async () => true,
		run: async (deps) => {
			forced = deps?.force;
			return { status: "saved", name: "x", at: T0, removed: 0 };
		},
	});
	expect(result).toEqual({
		status: "done",
		outcome: { status: "saved", name: "x", at: T0, removed: 0 },
	});
	expect(forced).toBe(true);
	expect(files.size).toBe(1);
});

test("choosing an empty folder with nothing stored is a normal first backup run, not an offer", async () => {
	const { folder } = memoryFolder();
	const result = await chooseBackupFolder("Pick", {
		folder,
		hasData: async () => false,
		run: async () => ({ status: "nothing" }),
	});
	expect(result).toEqual({ status: "done", outcome: { status: "nothing" } });
});

test("closing the picker is cancelled, and a folder that cannot be read is a problem", async () => {
	const closed = memoryFolder();
	closed.folder.choose = async () => null;
	expect(await chooseBackupFolder("Pick", { folder: closed.folder })).toEqual({
		status: "cancelled",
	});
	const broken = memoryFolder();
	broken.fail.list = "folder-missing";
	expect(await chooseBackupFolder("Pick", { folder: broken.folder })).toEqual({
		status: "done",
		outcome: { status: "problem", problem: "folder-missing" },
	});
	const unwritable = memoryFolder();
	unwritable.folder.choose = async () => {
		throw "not-writable";
	};
	// A folder the system refuses is not a plain failure: the page explains how to allow it.
	expect(await chooseBackupFolder("Pick", { folder: unwritable.folder })).toEqual({
		status: "no-permission",
	});
	const gone = memoryFolder();
	gone.folder.choose = async () => {
		throw "folder-missing";
	};
	expect(await chooseBackupFolder("Pick", { folder: gone.folder })).toEqual({
		status: "done",
		outcome: { status: "problem", problem: "folder-missing" },
	});
});

test("stored data means texts, cards or any history, and an unusable database means none", async () => {
	const { openLearningStore, resetDatabaseForTests } = await import("./database");
	const { openTestDriver } = await import("./testDriver");
	try {
		const store = await openLearningStore(async () => openTestDriver());
		expect(await hasStoredData()).toBe(false);
		await store?.texts.add({ content: "これはテストです。", source: "paste", title: "T" });
		expect(await hasStoredData()).toBe(true);
	} finally {
		resetDatabaseForTests();
	}
	try {
		await openLearningStore(async () => {
			throw new Error("cannot open");
		});
		expect(await hasStoredData()).toBe(false);
	} finally {
		resetDatabaseForTests();
	}
});

test("on Android the folder is the android-backup plugin, with the same names and the plugin's own result shapes", async () => {
	const name = "kanatype-backup-2026-12-19T203015Z.json";
	let folderAnswer: unknown = { value: "Internal storage/Documents/KanaType" };
	const fake = installFakeTauri({
		"plugin:android-backup|folder": () => folderAnswer,
		"plugin:android-backup|choose": () => ({ value: null }),
		"plugin:android-backup|list": () => ({ files: [{ name, size: 3, modifiedMs: 1 }] }),
		"plugin:android-backup|read": () => ({ value: "{}" }),
	});
	try {
		expect(await androidBackupFolder.folder()).toBe("Internal storage/Documents/KanaType");
		// A plugin that drops a null key still means "no folder".
		folderAnswer = {};
		expect(await androidBackupFolder.folder()).toBeNull();
		expect(await androidBackupFolder.choose("ignored")).toBeNull();
		expect(await androidBackupFolder.list()).toEqual([{ name, size: 3, modifiedMs: 1 }]);
		expect(await androidBackupFolder.read(name)).toBe("{}");
		await androidBackupFolder.write(name, "{}");
		await androidBackupFolder.remove(name);
		await androidBackupFolder.clear();
		expect(fake.calls).toEqual([
			{ cmd: "plugin:android-backup|folder", args: {} },
			{ cmd: "plugin:android-backup|folder", args: {} },
			{ cmd: "plugin:android-backup|choose", args: {} },
			{ cmd: "plugin:android-backup|list", args: {} },
			{ cmd: "plugin:android-backup|read", args: { name } },
			{ cmd: "plugin:android-backup|write", args: { name, contents: "{}" } },
			{ cmd: "plugin:android-backup|remove", args: { name } },
			{ cmd: "plugin:android-backup|clear", args: {} },
		]);
	} finally {
		fake.restore();
	}
});

test("the folder in use follows the platform: the plugin on Android, the commands on the desktop", () => {
	const scope = globalThis as unknown as Record<string, unknown>;
	const savedNavigator = Object.getOwnPropertyDescriptor(globalThis, "navigator");
	const savedTauri = scope.isTauri;
	try {
		scope.isTauri = true;
		Object.defineProperty(globalThis, "navigator", {
			value: { userAgent: "Mozilla/5.0 (Linux; Android 14)" },
			configurable: true,
		});
		expect(backupFolder()).toBe(androidBackupFolder);
		Object.defineProperty(globalThis, "navigator", {
			value: { userAgent: "Mozilla/5.0 (X11; Linux x86_64)" },
			configurable: true,
		});
		expect(backupFolder()).toBe(tauriBackupFolder);
	} finally {
		if (savedNavigator) Object.defineProperty(globalThis, "navigator", savedNavigator);
		if (savedTauri === undefined) delete scope.isTauri;
		else scope.isTauri = savedTauri;
	}
});
