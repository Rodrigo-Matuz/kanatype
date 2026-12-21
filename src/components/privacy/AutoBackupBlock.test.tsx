import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { backupPrompt, readPreference } from "@/lib/core/preferences";
import {
	type BackupFolder,
	backupFileName,
	setBackupFolderForTests,
} from "@/lib/storage/autoBackup";
import { openLearningStore, resetDatabaseForTests } from "@/lib/storage/database";
import { openTestDriver } from "@/lib/storage/testDriver";
import AutoBackupBlock from "./AutoBackupBlock";

const names = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
	"isTauri",
] as const;

afterEach(() => {
	resetDatabaseForTests();
	setBackupFolderForTests(null);
});

/** A folder in memory that records what the page asked of it. */
function memoryFolder(chosen: string | null, picks: string | null = "D:/picked") {
	const state = {
		chosen,
		files: new Map<string, string>(),
		picked: [] as string[],
		cleared: 0,
		/** The system refuses files in the picked folder (Windows' Controlled folder access) while true. */
		blocked: false,
		pending: null as string | null,
		/** A backup that is refused while the folder is already chosen. */
		refuseWrites: false,
	};
	const folder: BackupFolder = {
		async folder() {
			return state.chosen;
		},
		async choose(title) {
			state.picked.push(title);
			if (picks !== null && state.blocked) {
				state.pending = picks;
				throw "not-writable";
			}
			if (picks !== null) state.chosen = picks;
			return picks;
		},
		async pending() {
			return state.pending;
		},
		async recheck() {
			if (state.blocked) throw "not-writable";
			state.refuseWrites = false;
			state.chosen = state.pending ?? state.chosen;
			state.pending = null;
			return state.chosen ?? "";
		},
		async program() {
			return "C:/Program Files/KanaType/kanatype.exe";
		},
		async clear() {
			state.cleared += 1;
			state.chosen = null;
		},
		async list() {
			return [...state.files.keys()]
				.sort()
				.reverse()
				.map((name) => ({ name, size: 1, modifiedMs: 0 }));
		},
		async write(name, contents) {
			if (state.refuseWrites) throw "not-writable";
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

async function render(options: { desktop: boolean; seedText?: boolean; windows?: boolean }) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = names.map((key) => [key, scope[key]] as const);
	const window = new Window({
		url: "http://localhost/#/settings/data",
		settings: {
			navigator: {
				userAgent: options.windows
					? "Mozilla/5.0 (Windows NT 10.0; Win64; x64) KanaTypeTest"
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
		IS_REACT_ACT_ENVIRONMENT: true,
	});
	if (options.desktop) scope.isTauri = true;
	const db = openTestDriver();
	const store = await openLearningStore(async () => db);
	if (options.seedText) {
		await store?.texts.add({ content: "これはテストです。", source: "paste", title: "Test" });
	}
	const messages: string[] = [];
	const offered: string[] = [];
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => {
		root.render(
			<LanguageProvider>
				<AutoBackupBlock
					onMessage={(text) => messages.push(text)}
					onRestore={(name) => offered.push(name)}
				/>
			</LanguageProvider>,
		);
	});
	const settle = () =>
		act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 20));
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
	return { host, settle, messages, offered, done };
}

const button = (host: HTMLElement, label: string) =>
	[...host.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
		b.textContent?.includes(label),
	);

test("outside the desktop app the section is not shown at all", async () => {
	const { folder } = memoryFolder(null);
	setBackupFolderForTests(folder);
	const page = await render({ desktop: false });
	expect(page.host.textContent).toBe("");
	await page.done();
});

test("with no folder chosen it explains the feature and its privacy cost, and offers to choose one", async () => {
	const { folder } = memoryFolder(null);
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true });
	const text = page.host.textContent ?? "";
	expect(text).toContain("Automatic backup");
	expect(text).toContain("every 3 days");
	expect(text).toContain("Deleting your data in KanaType does not delete them.");
	expect(button(page.host, "Choose a folder")).toBeDefined();
	expect(button(page.host, "Back up now")).toBeUndefined();
	await page.done();
});

test("choosing a folder turns it on and makes the first backup at once", async () => {
	const { state, folder } = memoryFolder(null);
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true, seedText: true });
	await act(async () => button(page.host, "Choose a folder")?.click());
	await page.settle();
	expect(state.picked).toEqual(["Choose a folder for your KanaType backups"]);
	expect(state.files.size).toBe(1);
	expect([...state.files.keys()][0]).toMatch(/^kanatype-backup-\d{4}-\d{2}-\d{2}T\d{6}Z\.json$/);
	expect(JSON.parse([...state.files.values()][0]).texts).toHaveLength(1);
	expect(page.messages).toEqual(["Backup saved"]);
	const text = page.host.textContent ?? "";
	expect(text).toContain("D:/picked");
	expect(text).toContain("1 backup in the folder");
	expect(button(page.host, "Stop automatic backup")).toBeDefined();
	await page.done();
});

test("with nothing stored the folder is kept, no empty backup is written, and the learner is told", async () => {
	const { state, folder } = memoryFolder(null);
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true });
	await act(async () => button(page.host, "Choose a folder")?.click());
	await page.settle();
	expect(state.chosen).toBe("D:/picked");
	expect(state.files.size).toBe(0);
	expect(page.messages[0]).toContain("nothing to back up yet");
	await page.done();
});

test("an existing folder shows its latest backup and count, and Back up now adds one", async () => {
	const { state, folder } = memoryFolder("D:/backups");
	state.files.set(backupFileName(Date.UTC(2026, 11, 1, 10, 0, 0)), "{}");
	state.files.set(backupFileName(Date.UTC(2026, 10, 28, 10, 0, 0)), "{}");
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true, seedText: true });
	const text = page.host.textContent ?? "";
	expect(text).toContain("D:/backups");
	expect(text).toContain("2 backups in the folder");
	expect(text).not.toContain("None yet");
	await act(async () => button(page.host, "Back up now")?.click());
	await page.settle();
	expect(state.files.size).toBe(3);
	expect(page.messages).toEqual(["Backup saved"]);
	await page.done();
});

test("stopping forgets the folder and leaves the backups, then offers to choose again", async () => {
	const { state, folder } = memoryFolder("D:/backups");
	state.files.set(backupFileName(Date.UTC(2026, 11, 1, 10, 0, 0)), "{}");
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true });
	await act(async () => button(page.host, "Stop automatic backup")?.click());
	await page.settle();
	expect(state.cleared).toBe(1);
	expect(state.files.size).toBe(1);
	expect(page.messages).toEqual([
		"Automatic backup is off. Your backups were left in the folder.",
	]);
	expect(button(page.host, "Choose a folder")).toBeDefined();
	await page.done();
});

test("a folder that cannot be reached says so and still offers the way out", async () => {
	const { folder } = memoryFolder("E:/unplugged");
	folder.list = async () => {
		throw "folder-missing";
	};
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true });
	const alert = page.host.querySelector('[role="alert"]');
	expect(alert?.textContent).toContain("can't find the folder");
	expect(button(page.host, "Change folder")).toBeDefined();
	expect(button(page.host, "Stop automatic backup")).toBeDefined();
	await page.done();
});

test("closing the folder picker changes nothing", async () => {
	const { state, folder } = memoryFolder(null, null);
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true, seedText: true });
	await act(async () => button(page.host, "Choose a folder")?.click());
	await page.settle();
	expect(state.chosen).toBeNull();
	expect(state.files.size).toBe(0);
	expect(page.messages).toEqual([]);
	await page.done();
});

test("Restore the newest backup hands the newest file to the page, and is off when there are none", async () => {
	const { state, folder } = memoryFolder("D:/backups");
	setBackupFolderForTests(folder);
	const empty = await render({ desktop: true });
	expect(button(empty.host, "Restore the newest backup")?.disabled).toBe(true);
	await empty.done();
	const older = backupFileName(Date.UTC(2026, 10, 28, 10, 0, 0));
	const newer = backupFileName(Date.UTC(2026, 11, 1, 10, 0, 0));
	state.files.set(older, "{}");
	state.files.set(newer, "{}");
	const page = await render({ desktop: true });
	await act(async () => button(page.host, "Restore the newest backup")?.click());
	expect(page.offered).toEqual([newer]);
	await page.done();
});

test("choosing a folder that already holds backups, with nothing stored, offers to restore instead of backing up", async () => {
	const { state, folder } = memoryFolder(null);
	const name = backupFileName(Date.UTC(2026, 11, 1, 10, 0, 0));
	state.files.set(name, "{}");
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true });
	await act(async () => button(page.host, "Choose a folder")?.click());
	await page.settle();
	expect(page.offered).toEqual([name]);
	expect(state.files.size).toBe(1);
	expect(page.messages).toEqual([]);
	await page.done();
});

test('stopping on purpose also stops the "Back up your data?" question for good', async () => {
	const { folder } = memoryFolder("D:/backups");
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true });
	await act(async () => button(page.host, "Stop automatic backup")?.click());
	await page.settle();
	expect(readPreference(backupPrompt)?.answer).toBe("ignored");
	await page.done();
});

const dialogText = (host: HTMLElement) => host.querySelector('[role="dialog"]')?.textContent ?? "";

test("a folder the system refuses opens the permission window, and Check again lets it in", async () => {
	const { state, folder } = memoryFolder(null);
	state.blocked = true;
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true, seedText: true, windows: true });
	await act(async () => button(page.host, "Choose a folder")?.click());
	await page.settle();
	// The window names the folder, the cause and what to allow; nothing was chosen or written.
	const text = dialogText(page.host);
	expect(text).toContain("KanaType does not have permission to write to this folder:");
	expect(text).toContain("D:/picked");
	expect(text).toContain("Controlled folder access");
	expect(text).toContain("C:/Program Files/KanaType/kanatype.exe");
	expect(state.chosen).toBeNull();
	expect(state.files.size).toBe(0);
	expect(page.messages).toEqual([]);
	// Pressing Check again before allowing it changes nothing and says so.
	await act(async () => button(page.host, "Check again")?.click());
	await page.settle();
	expect(dialogText(page.host)).toContain("Still no permission");
	// Once Windows lets KanaType in, the window closes, the folder is the backup folder, the first
	// backup is made and the page says it worked.
	state.blocked = false;
	await act(async () => button(page.host, "Check again")?.click());
	await page.settle();
	expect(page.host.querySelector('[role="dialog"]')).toBeNull();
	expect(state.chosen).toBe("D:/picked");
	expect(state.files.size).toBe(1);
	expect(page.messages).toEqual(["That worked. KanaType can save backups in this folder now."]);
	expect(page.host.textContent).toContain("D:/picked");
	await page.done();
});

test("the permission window has its own wording where Windows is not the system", async () => {
	const { state, folder } = memoryFolder(null);
	state.blocked = true;
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true, windows: false });
	await act(async () => button(page.host, "Choose a folder")?.click());
	await page.settle();
	const text = dialogText(page.host);
	expect(text).toContain("The folder may belong to someone else or be read-only.");
	expect(text).not.toContain("Controlled folder access");
	expect(text).not.toContain("kanatype.exe");
	await page.done();
});

test("Choose another folder in the permission window closes it and opens the picker again", async () => {
	const { state, folder } = memoryFolder(null);
	state.blocked = true;
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true });
	await act(async () => button(page.host, "Choose a folder")?.click());
	await page.settle();
	state.blocked = false;
	await act(async () => button(page.host, "Choose another folder")?.click());
	await page.settle();
	expect(state.picked).toHaveLength(2);
	expect(page.host.querySelector('[role="dialog"]')).toBeNull();
	expect(state.chosen).toBe("D:/picked");
	await page.done();
});

test("Not now closes the permission window and keeps the page as it was", async () => {
	const { state, folder } = memoryFolder(null);
	state.blocked = true;
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true });
	await act(async () => button(page.host, "Choose a folder")?.click());
	await page.settle();
	await act(async () => button(page.host, "Not now")?.click());
	await page.settle();
	expect(page.host.querySelector('[role="dialog"]')).toBeNull();
	expect(state.chosen).toBeNull();
	expect(button(page.host, "Choose a folder")).toBeDefined();
	await page.done();
});

test("a chosen folder that stops taking files opens the window on Back up now, and Fix the permission reopens it", async () => {
	const { state, folder } = memoryFolder("D:/backups");
	state.refuseWrites = true;
	setBackupFolderForTests(folder);
	const page = await render({ desktop: true, seedText: true, windows: true });
	await act(async () => button(page.host, "Back up now")?.click());
	await page.settle();
	expect(dialogText(page.host)).toContain("D:/backups");
	expect(page.messages).toEqual([]);
	await act(async () => button(page.host, "Not now")?.click());
	await page.settle();
	// The page keeps the problem and a way back to the window.
	expect(button(page.host, "Fix the permission")).toBeDefined();
	await act(async () => button(page.host, "Fix the permission")?.click());
	await page.settle();
	expect(dialogText(page.host)).toContain("D:/backups");
	state.refuseWrites = false;
	await act(async () => button(page.host, "Check again")?.click());
	await page.settle();
	expect(page.host.querySelector('[role="dialog"]')).toBeNull();
	expect(state.files.size).toBe(1);
	expect(page.messages).toEqual(["That worked. KanaType can save backups in this folder now."]);
	expect(button(page.host, "Fix the permission")).toBeUndefined();
	await page.done();
});
