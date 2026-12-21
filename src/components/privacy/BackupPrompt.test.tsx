import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { backupPrompt, readPreference, writePreference } from "@/lib/core/preferences";
import {
	type BackupFolder,
	backupFileName,
	setBackupFolderForTests,
} from "@/lib/storage/autoBackup";
import { setBackupFilesForTests } from "@/lib/storage/backupFile";
import { FIRST_REMINDER_MS, remindLater } from "@/lib/storage/backupPrompt";
import { openLearningStore, resetDatabaseForTests } from "@/lib/storage/database";
import { serializeExport } from "@/lib/storage/exportFile";
import { createLearningStore } from "@/lib/storage/learningStore";
import { migrate } from "@/lib/storage/migrations";
import { migrations } from "@/lib/storage/schema";
import { openTestDriver } from "@/lib/storage/testDriver";
import BackupPrompt from "./BackupPrompt";

const names = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"KeyboardEvent",
	"IS_REACT_ACT_ENVIRONMENT",
	"isTauri",
] as const;

afterEach(() => {
	setBackupFilesForTests(null);
	resetDatabaseForTests();
	setBackupFolderForTests(null);
});

/** A folder in memory that records what the prompt asked of it. */
function memoryFolder(chosen: string | null = null, files: Record<string, string> = {}) {
	const state = {
		chosen,
		files: new Map(Object.entries(files)),
		picked: 0,
		/** The system refuses files in the picked folder while true. */
		blocked: false,
		pending: null as string | null,
	};
	const folder: BackupFolder = {
		async folder() {
			return state.chosen;
		},
		async choose() {
			state.picked += 1;
			if (state.blocked) {
				state.pending = "D:/picked";
				throw "not-writable";
			}
			state.chosen = "D:/picked";
			return state.chosen;
		},
		async pending() {
			return state.pending;
		},
		async recheck() {
			if (state.blocked) throw "not-writable";
			state.chosen = state.pending ?? state.chosen;
			state.pending = null;
			return state.chosen ?? "";
		},
		async program() {
			return null;
		},
		async clear() {
			state.chosen = null;
		},
		async list() {
			return [...state.files.keys()].map((name) => ({ name, size: 1, modifiedMs: 0 }));
		},
		async write(name, contents) {
			state.files.set(name, contents);
		},
		async remove(name) {
			state.files.delete(name);
		},
		async read(name) {
			return state.files.get(name) ?? "";
		},
	};
	return { state, folder };
}

const TEXT = { content: "これはテストです。", source: "paste", title: "Test" } as const;

/** What a backup file holds when one text was stored. */
async function backupWithOneText(): Promise<string> {
	const driver = openTestDriver();
	await migrate(driver, migrations);
	const store = createLearningStore(driver);
	await store.texts.add(TEXT);
	return serializeExport(await store.exportAll());
}

async function render(options: {
	seedText?: boolean;
	prefs?: Record<string, string>;
	android?: boolean;
}) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = names.map((key) => [key, scope[key]] as const);
	const window = new Window({
		url: "http://localhost/",
		settings: {
			navigator: {
				userAgent: options.android
					? "Mozilla/5.0 (Linux; Android 14) KanaTypeTest"
					: "Mozilla/5.0 (X11; Linux x86_64) KanaTypeTest",
			},
		},
	});
	Object.assign(globalThis, {
		window,
		document: window.document,
		navigator: window.navigator,
		localStorage: window.localStorage,
		HTMLElement: window.HTMLElement,
		Node: window.Node,
		Event: window.Event,
		KeyboardEvent: window.KeyboardEvent,
		IS_REACT_ACT_ENVIRONMENT: true,
		isTauri: true,
	});
	for (const [key, value] of Object.entries(options.prefs ?? {}))
		window.localStorage.setItem(key, value);
	const store = await openLearningStore(async () => openTestDriver());
	if (options.seedText) await store?.texts.add(TEXT);
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => {
		root.render(
			<LanguageProvider>
				<BackupPrompt first={5} every={600_000} />
			</LanguageProvider>,
		);
	});
	const settle = () =>
		act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 40));
		});
	await settle();
	const done = async () => {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	};
	return { host, store, settle, done };
}

const button = (label: string) =>
	[...document.querySelectorAll<HTMLButtonElement>("button")].find(
		(b) => b.textContent?.trim() === label,
	);
const dialogText = () => document.querySelector('[role="dialog"]')?.textContent ?? "";

test("nothing is asked while nothing is stored", async () => {
	setBackupFolderForTests(memoryFolder().folder);
	const page = await render({});
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	await page.done();
});

test("nothing is asked once a folder is chosen, or after Ignore", async () => {
	setBackupFolderForTests(memoryFolder("D:/backups").folder);
	const chosen = await render({ seedText: true });
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	await chosen.done();
	setBackupFolderForTests(memoryFolder().folder);
	const ignored = await render({
		seedText: true,
		prefs: { "kanatype-backup-prompt": '{"answer":"ignored","snoozed":0,"nextAt":0}' },
	});
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	await ignored.done();
});

test("with something stored and no folder the question is asked, with its three answers", async () => {
	setBackupFolderForTests(memoryFolder().folder);
	const page = await render({ seedText: true });
	const text = dialogText();
	expect(text).toContain("Back up your data?");
	expect(text).toContain("every 3 days");
	expect(text).toContain("KanaType Plus");
	expect(text).toContain("not available yet");
	for (const label of ["Enable", "Remind me later", "Ignore"])
		expect(button(label)).toBeDefined();
	await page.done();
});

test("Remind me later closes it and asks again in 3 days", async () => {
	setBackupFolderForTests(memoryFolder().folder);
	const page = await render({ seedText: true });
	const before = Date.now();
	await act(async () => button("Remind me later")?.click());
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	const record = readPreference(backupPrompt);
	expect(record?.answer).toBe("later");
	expect(record?.snoozed).toBe(1);
	expect(record?.nextAt).toBeGreaterThanOrEqual(before + FIRST_REMINDER_MS);
	expect(record?.nextAt).toBeLessThan(Date.now() + FIRST_REMINDER_MS + 1000);
	await page.done();
});

test("a snoozed question stays quiet until its time and then comes back", async () => {
	setBackupFolderForTests(memoryFolder().folder);
	const waiting = await render({
		seedText: true,
		prefs: { "kanatype-backup-prompt": JSON.stringify(remindLater(null, Date.now())) },
	});
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	await waiting.done();
	const due = await render({
		seedText: true,
		prefs: {
			"kanatype-backup-prompt": JSON.stringify(
				remindLater(null, Date.now() - FIRST_REMINDER_MS - 1000),
			),
		},
	});
	expect(dialogText()).toContain("Back up your data?");
	await due.done();
});

test("Escape counts as Remind me later, never as a refusal", async () => {
	setBackupFolderForTests(memoryFolder().folder);
	const page = await render({ seedText: true });
	await act(async () => {
		document
			.querySelector('[role="dialog"]')
			?.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
	});
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	expect(readPreference(backupPrompt)?.answer).toBe("later");
	await page.done();
});

test("Ignore closes it for good", async () => {
	setBackupFolderForTests(memoryFolder().folder);
	const page = await render({ seedText: true });
	await act(async () => button("Ignore")?.click());
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	expect(readPreference(backupPrompt)?.answer).toBe("ignored");
	await page.done();
});

test("Enable chooses a folder, makes the first backup and clears the question", async () => {
	const { state, folder } = memoryFolder();
	setBackupFolderForTests(folder);
	const page = await render({ seedText: true, prefs: {} });
	writePreference(backupPrompt, remindLater(null, 0));
	await act(async () => button("Enable")?.click());
	await page.settle();
	expect(state.picked).toBe(1);
	expect(state.files.size).toBe(1);
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	expect(readPreference(backupPrompt)).toBeNull();
	expect(document.body.textContent).toContain("Automatic backup is on");
	await page.done();
});

test("Enable on a new installation with backups in the folder offers to restore the newest", async () => {
	const name = backupFileName(Date.UTC(2026, 11, 1, 10, 0, 0));
	const { state, folder } = memoryFolder(null, { [name]: await backupWithOneText() });
	setBackupFolderForTests(folder);
	// The safety copy a restore saves first goes nowhere in this test.
	setBackupFilesForTests({
		pick: async () => null,
		writeSafetyCopy: async () => {},
		removeSafetyCopy: async () => {},
	});
	// Something must be stored for the question to be asked; the restore offer needs the store empty.
	const page = await render({ seedText: true });
	const store = await openLearningStore();
	await store?.texts.removeAll();
	await act(async () => button("Enable")?.click());
	await page.settle();
	const dialog = document.querySelector('[role="alertdialog"]');
	expect(dialog?.textContent).toContain("Restore this backup?");
	expect(dialog?.textContent).toContain("1 text");
	expect(state.files.size).toBe(1);
	const confirm = [...(dialog?.querySelectorAll("button") ?? [])].find((b) =>
		b.textContent?.includes("Replace with this backup"),
	);
	await act(async () => confirm?.click());
	await page.settle();
	expect((await store?.texts.list())?.length).toBe(1);
	expect(document.body.textContent).toContain("Backup restored");
	await page.done();
});

test("Enable with the picker closed leaves the question open", async () => {
	const { folder } = memoryFolder();
	folder.choose = async () => null;
	setBackupFolderForTests(folder);
	const page = await render({ seedText: true });
	await act(async () => button("Enable")?.click());
	await page.settle();
	expect(dialogText()).toContain("Back up your data?");
	expect(readPreference(backupPrompt)).toBeNull();
	await page.done();
});

test("on Android, Enable with a folder that cannot be written explains and stays open", async () => {
	// There is no Windows Security (or program path) to point at on a phone: the plain sentence stays.
	const { folder } = memoryFolder();
	folder.choose = async () => {
		throw "not-writable";
	};
	setBackupFolderForTests(folder);
	const page = await render({ seedText: true, android: true });
	await act(async () => button("Enable")?.click());
	await page.settle();
	expect(document.querySelector('[role="alert"]')?.textContent).toContain("can't save files");
	expect(button("Enable")).toBeDefined();
	await page.done();
});

test("Enable on a folder the system refuses shows the permission window, and Check again finishes the choice", async () => {
	const { state, folder } = memoryFolder();
	state.blocked = true;
	setBackupFolderForTests(folder);
	const page = await render({ seedText: true });
	await act(async () => button("Enable")?.click());
	await page.settle();
	expect(dialogText()).toContain("KanaType does not have permission to write to this folder:");
	expect(dialogText()).toContain("D:/picked");
	expect(state.chosen).toBeNull();
	// Still refused: the window stays and says so.
	await act(async () => button("Check again")?.click());
	await page.settle();
	expect(dialogText()).toContain("Still no permission");
	// Allowed: the question is answered for good, a backup is made and a toast confirms it.
	state.blocked = false;
	await act(async () => button("Check again")?.click());
	await page.settle();
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	expect(state.chosen).toBe("D:/picked");
	expect(state.files.size).toBe(1);
	expect(readPreference(backupPrompt)).toBeNull();
	expect(page.host.ownerDocument.body.textContent).toContain("Automatic backup is on");
	await page.done();
});

test("Not now in the permission window goes back to the question, which can still be put off", async () => {
	const { state, folder } = memoryFolder();
	state.blocked = true;
	setBackupFolderForTests(folder);
	const page = await render({ seedText: true });
	await act(async () => button("Enable")?.click());
	await page.settle();
	await act(async () => button("Not now")?.click());
	await page.settle();
	expect(dialogText()).toContain("Back up your data?");
	await act(async () => button("Remind me later")?.click());
	expect(document.querySelector('[role="dialog"]')).toBeNull();
	expect(readPreference(backupPrompt)?.answer).toBe("later");
	await page.done();
});
