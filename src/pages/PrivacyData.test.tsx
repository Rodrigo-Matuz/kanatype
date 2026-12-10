import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import {
	databaseStatus,
	openLearningStore,
	resetDatabaseForTests,
	setDatabaseFilesForTests,
} from "@/lib/storage/database";
import { MigrationError } from "@/lib/storage/migrations";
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
afterEach(() => resetDatabaseForTests());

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
		settings: { navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14) KanataTypeTest" } },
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
	const history = [...host.querySelectorAll(".data-block")].find(
		(block) => block.querySelector("h2")?.textContent === "Your history",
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
	expect(host.textContent).toContain("newer version of KanataType");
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
