import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { type BackupFiles, setBackupFilesForTests } from "@/lib/storage/backupFile";
import {
	databaseStatus,
	openLearningStore,
	resetDatabaseForTests,
	setDatabaseFilesForTests,
} from "@/lib/storage/database";
import { createLearningStore, type LearningExport } from "@/lib/storage/learningStore";
import { MigrationError, migrate } from "@/lib/storage/migrations";
import { migrations } from "@/lib/storage/schema";
import { openTestDriver } from "@/lib/storage/testDriver";
import PrivacyDataPage, { formatBytes } from "./PrivacyData";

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
	setBackupFilesForTests(null);
});

async function render(options: {
	tauri: boolean;
	prefs?: Record<string, string>;
	seed?: boolean;
	/** Called when the practice algorithm's progress is cleared. */
	onReset?: () => void;
	/** The database fails to open with this error until `fixed.now` becomes true. */
	broken?: { error: Error; fixed: { now: boolean } };
}) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = names.map((key) => [key, scope[key]] as const);
	const window = new Window({
		url: "http://localhost/#/settings/data",
		settings: { navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14) KanaTypeTest" } },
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
	if (options.tauri) (globalThis as Record<string, unknown>).isTauri = true;
	for (const [key, value] of Object.entries(options.prefs ?? {}))
		window.localStorage.setItem(key, value);
	const db = openTestDriver();
	if (options.broken) {
		const { error, fixed } = options.broken;
		await openLearningStore(async () => {
			if (!fixed.now) throw error;
			return db;
		});
	}
	if (options.seed) {
		const store = await openLearningStore(async () => db);
		await store?.record({
			sessions: [
				{
					id: "s",
					kind: "practice",
					startedAt: Date.now(),
					endedAt: null,
					activeMs: 5000,
					scripts: "hiragana",
					kanaMode: "mixed",
					format: "type",
					jlptLevel: 5,
					jlptScope: "through",
					language: "en",
					platform: "android",
					answered: 2,
					firstTryCorrect: 1,
					bestStreak: 1,
				},
			],
			attempts: [0, 1].map((i) => ({
				id: `a${i}`,
				sessionId: "s",
				at: Date.now() + i,
				promptKey: "hiragana:あ",
				shownAs: "hiragana",
				format: "type",
				outcome: "correct" as const,
				firstTry: true,
				wrongCount: 0,
				wrongLabels: [],
				hinted: false,
				responseMs: 900,
				activeMs: 900,
			})),
		});
	}
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => {
		root.render(
			<LanguageProvider>
				<MemoryRouter>
					<PrivacyDataPage onResetProgress={options.onReset ?? (() => {})} />
				</MemoryRouter>
			</LanguageProvider>,
		);
	});
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
	});
	const done = async () => {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	};
	return { host, db, done };
}

const button = (host: HTMLElement, label: string) =>
	[...host.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
		b.textContent?.includes(label),
	);

test("it opens like Settings: three facts, a side navigation, and numbered groups", async () => {
	const { host, done } = await render({ tauri: true, prefs: ON, seed: true });
	const facts = [...host.querySelectorAll(".data-fact")].map((fact) => [
		fact.querySelector("dt")?.textContent,
		fact.querySelector("dd")?.textContent,
	]);
	expect(facts).toEqual([
		["Practice history", "On"],
		["Stored", "On this device only"],
		["Practice data uploaded", "Never"],
	]);
	const groups = [...host.querySelectorAll(".settings-group-block h2")].map((h) => h.textContent);
	expect(groups).toEqual([
		"What is kept",
		"History and export",
		"Backup and restore",
		"Start over",
	]);
	const nav = [...host.querySelectorAll(".settings-nav button")].map((b) => b.textContent);
	expect(nav).toEqual(groups);
	// Every nav entry points at a group that exists.
	for (const id of ["data-kept", "data-history", "data-backup", "data-delete"]) {
		expect(host.querySelector(`#${id}`)).not.toBeNull();
	}
	await done();
});

test("in the browser the facts say history is desktop and Android only, and there is no backup group", async () => {
	const { host, done } = await render({ tauri: false });
	expect(host.querySelector(".data-fact dd")?.textContent).toBe("Desktop and Android only");
	const nav = [...host.querySelectorAll(".settings-nav button")].map((b) => b.textContent);
	expect(nav).toEqual(["What is kept", "History and export", "Start over"]);
	await done();
});

test("formatBytes", () => {
	expect(formatBytes(512)).toBe("512 B");
	expect(formatBytes(4096)).toBe("4.0 KB");
	expect(formatBytes(200 * 1024)).toBe("200 KB");
	expect(formatBytes(3 * 1024 * 1024)).toBe("3.0 MB");
});

/** Opens the delete dialog, confirms it and lets the deletion finish. */
async function confirmDeleteAll(host: HTMLElement) {
	await act(async () => button(host, "Delete all learning data")?.click());
	await act(async () => {
		[...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')]
			.find((b) => b.textContent?.includes("Delete all learning data"))
			?.click();
		await new Promise((resolve) => setTimeout(resolve, 30));
	});
}

test("in the browser there is no history, but the algorithm's progress can still be deleted", async () => {
	let resets = 0;
	const { host, done } = await render({
		tauri: false,
		onReset: () => {
			resets += 1;
		},
	});
	expect(host.textContent).toContain("History is available in the desktop and Android apps.");
	expect(host.textContent).not.toContain("update check");
	await confirmDeleteAll(host);
	expect(resets).toBe(1);
	expect(host.textContent).toContain("Learning data deleted");
	expect(databaseStatus().state).toBe("idle");
	await done();
});

test("with history never turned on it shows no stats, and deleting never creates a database", async () => {
	let resets = 0;
	const { host, done } = await render({
		tauri: true,
		onReset: () => {
			resets += 1;
		},
	});
	expect(host.textContent).toContain("No history has been recorded on this device.");
	expect(host.textContent).toContain("Practice history is off");
	await confirmDeleteAll(host);
	expect(resets).toBe(1);
	expect(host.textContent).toContain("Learning data deleted");
	expect(databaseStatus().state).toBe("idle");
	await done();
});

test("with history on it shows the counts, then deletes history and progress together after confirmation", async () => {
	let resets = 0;
	const { host, db, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: true,
		onReset: () => {
			resets += 1;
		},
	});
	const text = host.textContent ?? "";
	expect(text).toContain("Practice history is on");
	const counts = [...host.querySelectorAll(".data-counts div")].map((row) => [
		row.querySelector("dt")?.textContent,
		row.querySelector("dd")?.textContent,
	]);
	expect(counts.slice(0, 3)).toEqual([
		["Answers", "2"],
		["Sessions", "1"],
		["Days practised", "1"],
	]);
	expect(text).toContain("update check");
	await act(async () => button(host, "Delete all learning data")?.click());
	const dialog = document.querySelector('[role="alertdialog"]')?.textContent ?? "";
	expect(dialog).toContain("practice history");
	expect(dialog).toContain("practice algorithm's progress");
	expect(dialog).toContain("can't be undone");
	// Cancel keeps everything.
	await act(async () => button(document.body, "Cancel")?.click());
	expect(resets).toBe(0);
	expect(Number((await db.select("SELECT COUNT(*) AS n FROM attempts"))[0].n)).toBe(2);
	await confirmDeleteAll(host);
	expect(resets).toBe(1);
	for (const table of ["sessions", "attempts", "rollups_daily"])
		expect(Number((await db.select(`SELECT COUNT(*) AS n FROM ${table}`))[0].n)).toBe(0);
	expect(host.textContent).toContain("Learning data deleted");
	await done();
});

const ON = { "kanatype-record-history": "on" };
const labels = (host: HTMLElement) => {
	const history = [...host.querySelectorAll(".setting")].find(
		(row) => row.querySelector("h3")?.textContent === "Your history",
	);
	return [...(history?.querySelectorAll<HTMLButtonElement>(".data-actions button") ?? [])].map(
		(b) => b.textContent?.trim(),
	);
};

test("a damaged file explains itself and offers retry, save-what-can-be-read and a new history", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: ON,
		broken: { error: new Error("file is not a database"), fixed: { now: false } },
	});
	expect(host.textContent).toContain("file is damaged and can't be read");
	expect(host.querySelector(".data-reason code")?.textContent).toBe("file is not a database");
	expect(labels(host)).toEqual(["Try again", "Save what can be read", "Start a new history"]);
	await done();
});

test("a file from a newer app is never offered for deletion", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: ON,
		broken: {
			error: new MigrationError("The database is version 9", "newer", 9),
			fixed: { now: false },
		},
	});
	expect(host.textContent).toContain("newer version of KanaType");
	expect(labels(host)).toEqual(["Try again", "Save what can be read"]);
	await done();
});

test("deleting learning data with an unusable history clears the progress and says the file is untouched", async () => {
	let resets = 0;
	const { host, done } = await render({
		tauri: true,
		prefs: ON,
		onReset: () => {
			resets += 1;
		},
		broken: {
			error: new MigrationError("The database is version 9", "newer", 9),
			fixed: { now: false },
		},
	});
	await confirmDeleteAll(host);
	expect(resets).toBe(1);
	expect(host.textContent).toContain(
		"Progress deleted, but the history file couldn't be cleared",
	);
	expect(databaseStatus()).toMatchObject({ state: "unavailable", problem: "newer" });
	await done();
});

test("a database that is only busy offers just Try again, and recovers", async () => {
	const fixed = { now: false };
	const { host, done } = await render({
		tauri: true,
		prefs: ON,
		broken: { error: new Error("database is locked"), fixed },
	});
	expect(labels(host)).toEqual(["Try again"]);
	fixed.now = true;
	await act(async () => button(host, "Try again")?.click());
	await act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 30));
	});
	expect(host.textContent).toContain("History is working again");
	expect(host.querySelector(".data-counts")).not.toBeNull();
	await done();
});

test("starting a new history asks first, then deletes the files and recovers", async () => {
	const fixed = { now: false };
	let removed = 0;
	setDatabaseFilesForTests({
		removeAll: async () => {
			removed += 1;
			fixed.now = true;
		},
	});
	const { host, done } = await render({
		tauri: true,
		prefs: ON,
		broken: { error: new Error("database disk image is malformed"), fixed },
	});
	await act(async () => button(host, "Start a new history")?.click());
	const dialog = document.querySelector('[role="alertdialog"]');
	expect(dialog?.textContent).toContain("permanently deletes the damaged history file");
	await act(async () => button(document.body, "Cancel")?.click());
	expect(removed).toBe(0);
	await act(async () => button(host, "Start a new history")?.click());
	await act(async () => {
		[...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')]
			.find((b) => b.textContent?.includes("Start new history"))
			?.click();
		await new Promise((resolve) => setTimeout(resolve, 40));
	});
	expect(removed).toBe(1);
	expect(host.textContent).toContain("New history started");
	expect(host.querySelector(".data-counts")).not.toBeNull();
	await done();
});

test("when the damaged file cannot be deleted it says so and keeps showing the problem", async () => {
	setDatabaseFilesForTests({ removeAll: async () => Promise.reject(new Error("in use")) });
	const { host, done } = await render({
		tauri: true,
		prefs: ON,
		broken: { error: new Error("file is not a database"), fixed: { now: false } },
	});
	await act(async () => button(host, "Start a new history")?.click());
	await act(async () => {
		[...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')]
			.find((b) => b.textContent?.includes("Start new history"))
			?.click();
		await new Promise((resolve) => setTimeout(resolve, 40));
	});
	expect(host.textContent).toContain("Couldn't remove the damaged file");
	expect(host.textContent).toContain("file is damaged and can't be read");
	await done();
});

test("saving what can be read from a file with nothing readable says so and writes nothing", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: ON,
		broken: { error: new Error("file is not a database"), fixed: { now: false } },
	});
	await act(async () => {
		button(host, "Save what can be read")?.click();
		await new Promise((resolve) => setTimeout(resolve, 40));
	});
	expect(host.textContent).toContain("Nothing in the file could be read");
	await done();
});

// --- Restore from a backup ---

/** A backup file's text: one text, one card and one practice session, made by another device. */
async function backupText(): Promise<string> {
	const db = openTestDriver();
	await migrate(db, migrations);
	const store = createLearningStore(db, { now: () => 1_700_000_000_000 });
	await store.texts.add({ content: "バックアップのテキスト", source: "paste" });
	await store.cards.addMany([{ deck: [], tags: [], front: "犬", answers: ["dog"] }]);
	await store.record({
		sessions: [
			{
				id: "from-backup",
				kind: "practice",
				startedAt: 1_700_000_000_000,
				endedAt: null,
				activeMs: 1000,
				scripts: "hiragana",
				kanaMode: "mixed",
				format: "type",
				jlptLevel: 5,
				jlptScope: "through",
				language: "en",
				platform: "android",
				answered: 0,
				firstTryCorrect: 0,
				bestStreak: 0,
			},
		],
		attempts: [],
	});
	return JSON.stringify(await store.exportAll());
}

/** Stand-ins for the file dialog and the safety copy, recording what the page asked of them. */
function fakeFiles(picked: string | null | Error) {
	const log = { picks: 0, saved: [] as LearningExport[], removed: 0, saveFails: false };
	const files: BackupFiles = {
		async pick() {
			log.picks += 1;
			if (picked instanceof Error) throw picked;
			return picked;
		},
		async writeSafetyCopy(data) {
			if (log.saveFails) throw new Error("disk full");
			log.saved.push(data);
		},
		async removeSafetyCopy() {
			log.removed += 1;
		},
	};
	setBackupFilesForTests(files);
	return log;
}

const tick = (ms = 40) => act(async () => new Promise<void>((resolve) => setTimeout(resolve, ms)));
const dialogText = () => document.querySelector('[role="alertdialog"]')?.textContent ?? "";
const dialogButton = (label: string) =>
	[...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')].find((b) =>
		b.textContent?.includes(label),
	);
const texts = async (db: ReturnType<typeof openTestDriver>) =>
	(await db.select("SELECT content FROM texts")).map((row) => row.content);

test("the browser has no database, so it offers no restore", async () => {
	const { host, done } = await render({ tauri: false });
	expect(button(host, "Restore from a backup")).toBeUndefined();
	await done();
});

test("a backup is read, described, and only replaces the data after confirmation", async () => {
	const log = fakeFiles(await backupText());
	const { host, db, done } = await render({ tauri: true, prefs: ON, seed: true });
	const store = await openLearningStore(async () => db);
	await store?.texts.add({ content: "今あるテキスト", source: "paste" });

	await act(async () => button(host, "Restore from a backup")?.click());
	await tick();
	expect(log.picks).toBe(1);
	const asked = dialogText();
	expect(asked).toContain("Restore this backup?");
	expect(asked).toContain("1 text, 1 card and 1 practice session");
	expect(asked).toContain("replaces the texts, cards and history");
	expect(asked).toContain("before-restore.json");
	// Choosing the file changed nothing.
	expect(await texts(db)).toEqual(["今あるテキスト"]);
	expect(log.saved).toHaveLength(0);

	// Declining keeps what there is.
	await act(async () => dialogButton("Keep what I have")?.click());
	expect(document.querySelector('[role="alertdialog"]')).toBeNull();
	expect(await texts(db)).toEqual(["今あるテキスト"]);
	expect(log.saved).toHaveLength(0);

	// Accepting saves a copy of the current data first, then replaces it.
	await act(async () => button(host, "Restore from a backup")?.click());
	await tick();
	await act(async () => dialogButton("Replace with this backup")?.click());
	await tick();
	expect(log.saved).toHaveLength(1);
	expect(log.saved[0].texts.map((text) => text.content)).toEqual(["今あるテキスト"]);
	expect(log.saved[0].attempts).toHaveLength(2);
	expect(await texts(db)).toEqual(["バックアップのテキスト"]);
	expect((await db.select("SELECT id FROM sessions")).map((row) => row.id)).toEqual([
		"from-backup",
	]);
	expect(host.textContent).toContain("Backup restored");
	await done();
});

test("a file that is not a usable backup is refused with the reason, and nothing is replaced", async () => {
	const cases: [string, string][] = [
		["not json", "That file is not a KanaType backup."],
		['{"app":"Other"}', "That file is not a KanaType backup."],
		[
			'{"app":"KanaType","kind":"learning-data","schemaVersion":99,"exportedAt":1}',
			"made by a newer KanaType",
		],
		[
			'{"app":"KanaType","kind":"learning-data","schemaVersion":4,"exportedAt":1,"meta":{}}',
			"file is damaged",
		],
	];
	for (const [file, message] of cases) {
		const log = fakeFiles(file);
		const { host, db, done } = await render({ tauri: true, prefs: ON, seed: true });
		const store = await openLearningStore(async () => db);
		await store?.texts.add({ content: "残る", source: "paste" });
		await act(async () => button(host, "Restore from a backup")?.click());
		await tick();
		expect(host.textContent, file).toContain(message);
		expect(document.querySelector('[role="alertdialog"]')).toBeNull();
		expect(await texts(db)).toEqual(["残る"]);
		expect(log.saved).toHaveLength(0);
		await done();
		resetDatabaseForTests();
	}
});

test("cancelling the file dialog, or a file that cannot be opened, changes nothing", async () => {
	const cancelled = fakeFiles(null);
	let page = await render({ tauri: true, prefs: ON, seed: true });
	await act(async () => button(page.host, "Restore from a backup")?.click());
	await tick();
	expect(cancelled.picks).toBe(1);
	expect(page.host.querySelector('[role="alertdialog"]')).toBeNull();
	expect(page.host.textContent).not.toContain("Couldn't");
	await page.done();
	resetDatabaseForTests();

	fakeFiles(new Error("denied"));
	page = await render({ tauri: true, prefs: ON, seed: true });
	await act(async () => button(page.host, "Restore from a backup")?.click());
	await tick();
	expect(page.host.textContent).toContain("Couldn't open that file.");
	await page.done();
});

test("if the safety copy cannot be saved, nothing is replaced and it says so", async () => {
	const log = fakeFiles(await backupText());
	log.saveFails = true;
	const { host, db, done } = await render({ tauri: true, prefs: ON, seed: true });
	const store = await openLearningStore(async () => db);
	await store?.texts.add({ content: "今あるテキスト", source: "paste" });
	await act(async () => button(host, "Restore from a backup")?.click());
	await tick();
	await act(async () => dialogButton("Replace with this backup")?.click());
	await tick();
	expect(host.textContent).toContain("Couldn't restore. Nothing was changed.");
	expect(await texts(db)).toEqual(["今あるテキスト"]);
	expect((await db.select("SELECT id FROM sessions")).map((row) => row.id)).toEqual(["s"]);
	await done();
});

test("deleting all learning data also deletes the copy saved before a restore", async () => {
	const log = fakeFiles(null);
	const { host, done } = await render({ tauri: true, prefs: ON, seed: true });
	await confirmDeleteAll(host);
	expect(log.removed).toBe(1);
	await done();
});
