import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { openLearningStore, resetDatabaseForTests } from "@/lib/storage/database";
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

async function render(options: { tauri: boolean; prefs?: Record<string, string>; seed?: boolean }) {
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
					<PrivacyDataPage />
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

test("in the browser it says history is not available and offers no delete", async () => {
	const { host, done } = await render({ tauri: false });
	expect(host.textContent).toContain("History is available in the desktop and Android apps.");
	expect(button(host, "Delete history")).toBeUndefined();
	expect(host.textContent).not.toContain("update check");
	await done();
});

test("with history never turned on it shows no stats and does not create a database", async () => {
	const { host, done } = await render({ tauri: true });
	expect(host.textContent).toContain("No history has been recorded on this device.");
	expect(host.textContent).toContain("Practice history is off");
	expect(button(host, "Delete history")).toBeUndefined();
	await done();
});

test("with history on it shows the counts, then deletes everything after confirmation", async () => {
	const { host, db, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: true,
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
	await act(async () => button(host, "Delete history")?.click());
	expect(document.querySelector('[role="alertdialog"]')?.textContent).toContain(
		"can't be undone",
	);
	// Cancel keeps the data.
	await act(async () => button(document.body, "Cancel")?.click());
	expect(Number((await db.select("SELECT COUNT(*) AS n FROM attempts"))[0].n)).toBe(2);
	await act(async () => button(host, "Delete history")?.click());
	await act(async () => {
		[...document.querySelectorAll<HTMLButtonElement>('[role="alertdialog"] button')]
			.find((b) => b.textContent?.includes("Delete history"))
			?.click();
		await new Promise((resolve) => setTimeout(resolve, 20));
	});
	for (const table of ["sessions", "attempts", "rollups_daily"])
		expect(Number((await db.select(`SELECT COUNT(*) AS n FROM ${table}`))[0].n)).toBe(0);
	expect(host.textContent).toContain("History deleted");
	await done();
});
