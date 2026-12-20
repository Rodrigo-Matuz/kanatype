import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { getDataByTypes } from "../data";
import { LanguageProvider } from "../i18n/LanguageProvider";
import { runBeforeClose } from "../lib/platform/closeFlush";
import {
	databaseStatus,
	openLearningStore,
	resetDatabaseForTests,
	retryDatabase,
} from "../lib/storage/database";
import { openTestDriver } from "../lib/storage/testDriver";
import App from "./App";

const browserGlobals = [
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

/** Runs the app as the Android app (Tauri, no window buttons) with history on or off, then unmounts it. */
async function practice(options: {
	history: boolean;
	open?: (
		db: ReturnType<typeof openTestDriver>,
	) => () => Promise<ReturnType<typeof openTestDriver>>;
	script?: (
		host: HTMLElement,
		window: Window,
		db: ReturnType<typeof openTestDriver>,
	) => Promise<void>;
}) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = browserGlobals.map((key) => [key, scope[key]] as const);
	const window = new Window({
		url: "http://localhost/#/",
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
		isTauri: true,
	});
	if (options.history) window.localStorage.setItem("kanatype-record-history", "on");
	const db = openTestDriver();
	if (options.open !== undefined) {
		await openLearningStore(options.open(db));
	} else {
		await openLearningStore(async () => db);
	}
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<MemoryRouter>
						<App />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		await options.script?.(host, window, db);
	} finally {
		await act(async () => root.unmount());
		// Disposing the recorder flushes asynchronously.
		await new Promise((resolve) => setTimeout(resolve, 50));
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
	return db;
}

async function type(host: HTMLElement, window: Window, answer: string) {
	const input = host.querySelector<HTMLInputElement>("#romaji-answer");
	const form = host.querySelector(".answer-form");
	if (!input || !form) throw new Error("Missing answer form");
	await act(async () => {
		Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(
			input,
			answer,
		);
		input.dispatchEvent(new Event("input", { bubbles: true }));
	});
	await act(async () => {
		form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
	});
}

const readingOnScreen = (host: HTMLElement) => {
	const glyph = host.querySelector(".character-glyph")?.textContent;
	const kana = getDataByTypes(["hiragana"]).find((item) => item.kana === glyph);
	if (!kana) throw new Error("Unknown glyph");
	return { kana, glyph };
};

test("history off (the default): answering writes nothing", async () => {
	const db = await practice({
		history: false,
		script: async (host, window) => {
			await type(host, window, readingOnScreen(host).kana.romaji);
		},
	});
	for (const table of ["sessions", "attempts", "rollups_daily"]) {
		expect(Number((await db.select(`SELECT COUNT(*) AS n FROM ${table}`))[0].n)).toBe(0);
	}
});

test("history on: a wrong try then the right answer is one attempt with its details", async () => {
	let glyph = "";
	const db = await practice({
		history: true,
		script: async (host, window) => {
			const shown = readingOnScreen(host);
			glyph = shown.glyph ?? "";
			await type(host, window, "zzz");
			await type(host, window, shown.kana.romaji);
		},
	});
	// Setup opened the database through the memoised driver, so the same rows are visible here.
	const attempts = await db.select("SELECT * FROM attempts");
	expect(attempts).toHaveLength(1);
	expect(attempts[0]).toMatchObject({
		prompt_key: `hiragana:${glyph}`,
		shown_as: "hiragana",
		format: "type",
		outcome: "correct",
		first_try: 0,
		wrong_count: 1,
		wrong_labels: '["zzz"]',
		hinted: 0,
	});
	expect(Number(attempts[0].response_ms)).toBeGreaterThanOrEqual(0);
	const [session] = await db.select("SELECT * FROM sessions");
	expect(session).toMatchObject({
		kind: "practice",
		scripts: "hiragana",
		kana_mode: "mixed",
		format: "type",
		jlpt_level: 5,
		jlpt_scope: "through",
		language: "en",
		platform: "android",
		answered: 1,
		first_try_correct: 0,
	});
	expect(attempts[0].session_id).toBe(session.id);
	// Turning history on took the "before history" baselines, once.
	expect((await db.select("SELECT 1 FROM meta WHERE key = 'seeded_from_progress'")).length).toBe(
		1,
	);
	const [day] = await db.select("SELECT answered, first_try_correct FROM rollups_daily");
	expect(day).toEqual({ answered: 1, first_try_correct: 0 });
});

test("history on: a skip is recorded as skipped", async () => {
	const db = await practice({
		history: true,
		script: async (host) => {
			const skip = [...host.querySelectorAll<HTMLButtonElement>("button")].find((button) =>
				button.textContent?.includes("Skip"),
			);
			if (!skip) throw new Error("Missing skip");
			await act(async () => skip.click());
		},
	});
	const attempts = await db.select("SELECT outcome, first_try FROM attempts");
	expect(attempts).toEqual([{ outcome: "skipped", first_try: 0 }]);
});

test("closing the window writes the answers still waiting for the timer", async () => {
	let before = -1;
	let after = -1;
	await practice({
		history: true,
		script: async (host, window, db) => {
			await type(host, window, readingOnScreen(host).kana.romaji);
			const count = async () =>
				Number((await db.select("SELECT COUNT(*) AS n FROM attempts"))[0].n);
			// The answer is buffered: the 3 s timer has not fired.
			before = await count();
			await act(async () => runBeforeClose());
			after = await count();
		},
	});
	expect(before).toBe(0);
	expect(after).toBe(1);
});

test("history on but the database cannot be opened: practice still works and says so", async () => {
	let counted = "";
	await practice({
		history: true,
		open: () => async () => {
			throw new Error("unable to open database file");
		},
		script: async (host, window) => {
			await type(host, window, readingOnScreen(host).kana.romaji);
			counted = host.textContent ?? "";
		},
	});
	expect(counted).toContain("1 answered");
	const status = databaseStatus();
	expect(status.state).toBe("unavailable");
});

test("after the database recovers, recording resumes without restarting the app", async () => {
	let busy = true;
	const db = await practice({
		history: true,
		open: (real) => async () => {
			if (busy) throw new Error("database is locked");
			return real;
		},
		script: async (host, window) => {
			// While the file cannot be opened the answer counts for practice but is not recorded.
			await type(host, window, readingOnScreen(host).kana.romaji);
			await act(async () => {
				// The next question appears after the short advance delay.
				await new Promise((resolve) => setTimeout(resolve, 700));
			});
			busy = false;
			await act(async () => {
				await retryDatabase();
			});
			await type(host, window, readingOnScreen(host).kana.romaji);
		},
	});
	expect(databaseStatus()).toEqual({ state: "ready" });
	const attempts = await db.select("SELECT first_try FROM attempts");
	expect(attempts).toEqual([{ first_try: 1 }]);
});
