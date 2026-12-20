import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { renderToString } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { notifyLearningDataChanged } from "@/lib/storage/changes";
import { openLearningStore, resetDatabaseForTests } from "@/lib/storage/database";
import type { AttemptRecord, SessionRecord } from "@/lib/storage/learningStore";
import { openTestDriver } from "@/lib/storage/testDriver";
import ResultsPage from "./Results";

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

const DAY = 86_400_000;

const settle = () =>
	act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 30));
	});

let counter = 0;
const session = (id: string, startedAt: number): SessionRecord => ({
	id,
	kind: "practice",
	startedAt,
	endedAt: null,
	activeMs: 0,
	scripts: "hiragana",
	kanaMode: "mixed",
	format: "type",
	jlptLevel: 5,
	jlptScope: "through",
	language: "en",
	platform: "desktop",
	answered: 0,
	firstTryCorrect: 0,
	bestStreak: 0,
});

/** `count` answers to one prompt, `right` of them right at the first try. */
function answers(
	sessionId: string,
	at: number,
	promptKey: string,
	count: number,
	right: number,
	over: Partial<AttemptRecord> = {},
): AttemptRecord[] {
	return Array.from({ length: count }, (_, i) => ({
		id: `a${++counter}`,
		sessionId,
		at: at + i,
		promptKey,
		shownAs: "hiragana",
		format: "type",
		outcome: "correct" as const,
		firstTry: i < right,
		wrongCount: i < right ? 0 : 1,
		wrongLabels: [],
		hinted: false,
		responseMs: 2000,
		activeMs: 2500,
		...over,
	}));
}

async function render(options: {
	tauri: boolean;
	prefs?: Record<string, string>;
	seed?: (now: number) => { sessions: SessionRecord[]; attempts: AttemptRecord[] };
	/** The tab to open: most tests are about kana and kanji, so that is the default. */
	tab?: "Overview" | "Kana and kanji" | "Text" | "Cards";
}) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = names.map((key) => [key, scope[key]] as const);
	const window = new Window({
		url: "http://localhost/#/results",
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
	const store = options.tauri ? await openLearningStore(async () => db) : null;
	if (options.seed && store) await store.record(options.seed(Date.now()));
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => {
		root.render(
			<LanguageProvider>
				<MemoryRouter>
					<ResultsPage />
				</MemoryRouter>
			</LanguageProvider>,
		);
	});
	await settle();
	const wanted = options.tab ?? "Kana and kanji";
	const tabButton = [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
		(button) => button.textContent === wanted,
	);
	if (tabButton && wanted !== "Overview") {
		await act(async () => tabButton.click());
		await settle();
	}
	const done = async () => {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	};
	return { host, store, done };
}

/** Text of the tile whose label contains `label`, as "label|value|detail"; undefined if none. */
const tile = (host: HTMLElement, label: string) => {
	const found = [...host.querySelectorAll(".results-tile")].find((el) =>
		el.querySelector("dt")?.textContent?.includes(label),
	);
	return found
		? Array.from(found.querySelectorAll("dt, dd"), (el) => el.textContent).join("|")
		: undefined;
};

const openTab = async (host: HTMLElement, label: string) => {
	const target = [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find(
		(b) => b.textContent === label,
	);
	if (!target) throw new Error(`no tab ${label}`);
	await act(async () => target.click());
	await settle();
};

const click = async (host: HTMLElement, label: string) => {
	const target = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
		(b) => b.textContent === label,
	);
	if (!target) throw new Error(`no button ${label}`);
	await act(async () => target.click());
	await settle();
};

/** Practice today and yesterday, and one day 40 days ago. */
const history = (now: number) => ({
	sessions: [session("s1", now), session("s2", now - DAY), session("s3", now - 40 * DAY)],
	attempts: [
		...answers("s1", now, "hiragana:あ", 12, 9),
		...answers("s2", now - DAY, "hiragana:い", 12, 6),
		...answers("s3", now - 40 * DAY, "katakana:ア", 20, 20, {
			shownAs: "katakana",
			format: "choice-4",
		}),
	],
});

test("the browser version says where results are kept and shows no numbers", async () => {
	const { host, done } = await render({ tauri: false });
	expect(host.textContent).toContain("Results are kept by the desktop and Android apps");
	expect(host.querySelector(".results-tiles")).toBeNull();
	await done();
});

test("with history off and no database there is nothing to show, and a way to turn it on", async () => {
	const { host, done } = await render({ tauri: true });
	expect(host.textContent).toContain("Practice history is off");
	expect(host.querySelector("a[href='/settings']")?.textContent).toBe("Open Settings");
	expect(host.querySelector(".results-tiles")).toBeNull();
	await done();
});

test("history on but empty says nothing is recorded yet", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
	});
	expect(host.textContent).toContain("Nothing recorded yet");
	expect(host.querySelector(".results-tiles")).toBeNull();
	await done();
});

test("the tiles are worked out from the window, and the window can be widened", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: history,
	});
	// 30 days: 24 answers, 15 of them right at the first try (62.5%), 24 timed at 2 s, 60 s of practice.
	expect(tile(host, "Answers")).toBe("Answers|24|Skipped: 0 · With a hint: 0");
	expect(tile(host, "Accuracy")).toBe("Accuracy|63%|Likely between 43% and 79%");
	expect(tile(host, "Recognition time")).toBe("Recognition time|2 s|Average of 24 timed answers");
	expect(tile(host, "Practice time")).toBe("Practice time|1 min|Sessions: 2");
	expect(tile(host, "Days practised")).toBe("Days practised|2|In this time window");
	// The streak is off by default.
	expect(tile(host, "Daily streak")).toBeUndefined();

	await click(host, "All time");
	expect(tile(host, "Answers")?.startsWith("Answers|44|")).toBe(true);
	expect(tile(host, "Days practised")).toBe("Days practised|3|In this time window");
	expect(tile(host, "Practice time")).toBe("Practice time|2 min|Sessions: 3");

	await click(host, "7 days");
	expect(tile(host, "Answers")?.startsWith("Answers|24|")).toBe(true);
	await done();
});

test("the streak shows only when switched on, and counts days in a row", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on", "kanatype-results-streak": "on" },
		seed: history,
		tab: "Overview",
	});
	// Today and yesterday are in a row; the day 40 days back is a separate run.
	expect(tile(host, "Daily streak")).toBe("Daily streak|2|Days in a row · longest 2");
	// The kana tab keeps to kana: the streak is an overview figure.
	await openTab(host, "Kana and kanji");
	expect(tile(host, "Daily streak")).toBeUndefined();
	await done();
});

test("a figure from too few answers is not shown as a percentage", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: (now) => ({
			sessions: [session("s1", now)],
			attempts: answers("s1", now, "hiragana:あ", 4, 4),
		}),
	});
	expect(tile(host, "Accuracy")).toBe("Accuracy|Not enough practice yet: 4 of 10 answers");
	expect(tile(host, "Recognition time")).toBe(
		"Recognition time|Not enough practice yet: 4 of 10 answers",
	);
	// One character with 4 answers: no ranking, and the grid marks it as too thin.
	expect(host.textContent).toContain(
		"need at least 4 characters with 10 answers each. So far: 0.",
	);
	expect(host.querySelector(".results-ranking")).toBeNull();
	expect(host.querySelector(".results-char")?.getAttribute("data-ranked")).toBe("false");
	expect(
		host.querySelector("#results-script")?.parentElement?.querySelector(".results-bar-value")
			?.textContent,
	).toBe("Not enough practice yet: 4 of 10 answers");
	await done();
});

test("every chart has the numbers behind it as a table", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: history,
	});
	const tables = [...host.querySelectorAll("details.results-table table")];
	// Accuracy and speed over time, the weekdays, and the two bar charts.
	expect(tables.map((t) => t.querySelector("caption")?.textContent)).toEqual([
		"Accuracy over time",
		"Answer speed over time",
		"Practice by weekday",
		"By script",
		"By answer mode",
	]);
	// Two practice days inside 30 days, in the trend; three in the 26-week calendar.
	expect(tables[0].querySelectorAll("tbody tr")).toHaveLength(2);
	expect(tables[1].querySelectorAll("tbody tr")).toHaveLength(2);
	// Each chart is an image with a name.
	const labels = [...host.querySelectorAll("svg[role='img'] > title")].map(
		(el) => el.textContent,
	);
	expect(labels).toHaveLength(2);
	expect(labels.every((label) => (label?.length ?? 0) > 20)).toBe(true);
	await done();
});

test("deleting the learning data empties the page at once", async () => {
	const { host, store, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: history,
	});
	expect(host.querySelector(".results-tiles")).not.toBeNull();
	await act(async () => {
		await store?.deleteAll();
		notifyLearningDataChanged();
	});
	await settle();
	expect(host.querySelector(".results-tiles")).toBeNull();
	expect(host.textContent).toContain("Nothing recorded yet");
	await done();
});

test("with recording off, earlier results stay and the page says new practice is not added", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-history-created": "yes" },
		seed: history,
	});
	expect(host.textContent).toContain("Recording is off now");
	expect(tile(host, "Answers")?.startsWith("Answers|24|")).toBe(true);
	await done();
});

test("the empty state renders on the server without a browser", () => {
	const html = renderToString(
		<LanguageProvider>
			<MemoryRouter>
				<ResultsPage />
			</MemoryRouter>
		</LanguageProvider>,
	);
	expect(html).toContain("Your results.");
	expect(html).not.toContain("results-tiles");
});

/** Gives the wrong answers (not the right ones) the wrong label that was typed. */
const withLabels = (list: AttemptRecord[], label: string) =>
	list.map((a) => (a.firstTry ? a : { ...a, wrongLabels: [label] }));

test("a repeated wrong answer becomes a remark only with enough evidence", async () => {
	const many = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: (now) => ({
			sessions: [session("s1", now)],
			attempts: withLabels(answers("s1", now, "hiragana:め", 12, 6), "nu"),
		}),
	});
	expect(many.host.querySelector(".results-insights")?.textContent).toBe(
		"For め you often answered “nu” (6 times).",
	);
	await many.done();
});

test("a wrong answer repeated only twice is not a remark", async () => {
	const few = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: (now) => ({
			sessions: [session("s1", now)],
			attempts: withLabels(answers("s1", now, "hiragana:め", 12, 10), "nu"),
		}),
	});
	expect(few.host.querySelector(".results-insights")).toBeNull();
	expect(few.host.textContent).toContain("No clear patterns yet");
	await few.done();
});

test("typing runs get a section, with averages only from three runs", async () => {
	const metrics = {
		characters: 10,
		typed: 10,
		correct: 9,
		incorrect: 1,
		corrected: 0,
		firstTryCorrect: 9,
		firstTryWrong: 1,
		deleted: 0,
		activeMs: 20_000,
		idleMs: 0,
		idleGaps: 0,
		cpm: 30,
		wpm5: null,
		accuracy: 0.9,
		completed: false,
		errorGraphemes: [],
	};
	const { host, store, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: history,
		tab: "Text",
	});
	expect(host.textContent).not.toContain("Typing your own texts");
	await act(async () => {
		await store?.challenges.record({ textId: null, at: Date.now(), metrics });
		await store?.challenges.record({ textId: null, at: Date.now(), metrics });
		notifyLearningDataChanged();
	});
	await settle();
	expect(host.textContent).toContain("Typing your own texts");
	expect(host.textContent).toContain("Averages need at least 3 runs: 2 so far.");
	await act(async () => {
		await store?.challenges.record({ textId: null, at: Date.now(), metrics });
		notifyLearningDataChanged();
	});
	await settle();
	expect(host.textContent).toContain("Characters per minute30");
	expect(host.textContent).toContain("Accuracy90%");
	await done();
});

test("someone who only types their own texts sees speed, accuracy, missed characters and each text", async () => {
	const base = {
		characters: 40,
		typed: 40,
		correct: 38,
		incorrect: 2,
		corrected: 0,
		firstTryCorrect: 38,
		firstTryWrong: 2,
		deleted: 0,
		activeMs: 60_000,
		idleMs: 0,
		idleGaps: 0,
		cpm: 100,
		wpm5: null,
		accuracy: 0.95,
		completed: true,
		errorGraphemes: [{ grapheme: "け", count: 3 }],
	};
	const { host, store, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
	});
	expect(host.textContent).toContain("Nothing recorded yet");
	await act(async () => {
		const added = await store?.texts.add({
			title: "Aozora",
			content: "吾輩は猫である。",
			source: "paste",
		});
		const textId = added?.ok ? added.text.id : null;
		const now = Date.now();
		await store?.challenges.record({ textId, at: now, metrics: { ...base, cpm: 90 } });
		await store?.challenges.record({ textId, at: now - DAY, metrics: { ...base, cpm: 110 } });
		await store?.challenges.record({
			textId: null,
			at: now - 2 * DAY,
			metrics: { ...base, cpm: null, accuracy: null },
		});
		notifyLearningDataChanged();
	});
	await settle();
	await openTab(host, "Text");
	// No kana practice at all: only the typing section, no empty kana tiles.
	expect(host.textContent).toContain("Typing your own texts");
	expect(host.querySelector("#results-insights")).toBeNull();
	expect(tile(host, "Runs")).toContain("3");
	expect(tile(host, "Time typing")).toContain("3 min");
	expect(tile(host, "Best speed")).toContain("110");
	expect(tile(host, "Characters per minute")).toContain("100");
	expect(host.textContent).toContain("Typing speed over time");
	expect(host.textContent).toContain("Typing accuracy over time");
	// Two days have a speed; the very short run is listed as such in the table.
	expect(host.querySelectorAll(".results-chart svg circle").length).toBe(4);
	expect(host.textContent).toContain("Too short");
	// Missed characters are summed over the runs: 3 runs x 3.
	expect(host.querySelector(".results-missed")?.textContent).toContain("けMissed: 9 · Runs: 3");
	const rows = [...host.querySelectorAll(".results-plain-table tbody tr")].map(
		(row) => row.textContent,
	);
	expect(rows).toHaveLength(2);
	expect(rows.some((row) => row?.includes("Aozora2"))).toBe(true);
	expect(rows.some((row) => row?.includes("A text you deleted1"))).toBe(true);
	await done();
});

test("the speed chart, session figures, weekdays and the extra table columns come from what was recorded", async () => {
	const seed = (now: number) => {
		const sessions = [0, 1, 2].map((i) => ({
			...session(`x${i}`, now - i * DAY),
			answered: 10,
			firstTryCorrect: 7,
			activeMs: 60_000 * (i + 1),
			bestStreak: 4 + i,
		}));
		return {
			sessions,
			attempts: sessions.flatMap((s, i) =>
				answers(s.id, now - i * DAY, `hiragana:あ${i}`, 10, 7, {
					responseMs: 1000 * (i + 1),
					hinted: i === 0,
				}),
			),
		};
	};
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed,
	});
	expect(host.textContent).toContain("Answer speed over time");
	// Three days each with 10 timed answers: three points on the line.
	const speedChart = host.querySelector("#results-speed")?.parentElement?.querySelector("svg");
	expect(speedChart?.querySelectorAll("circle").length).toBe(3);
	expect(tile(host, "Typical session")).toBe("Typical session|2 min|Sessions averaged: 3");
	expect(tile(host, "Answers per session")).toContain("10");
	expect(tile(host, "Longest session")).toContain("3 min");
	expect(tile(host, "Longest run of right answers")).toContain("6");
	// Weekdays: seven rows, and three of them have practice (10 answers each).
	const weekdays = host.querySelector("#results-weekday")?.parentElement;
	expect(weekdays?.querySelectorAll(".results-bars li")).toHaveLength(7);
	expect(weekdays?.textContent?.match(/Answers: 10 · Days: 1/g)).toHaveLength(3);
	expect(weekdays?.textContent?.match(/No practice/g)).toHaveLength(4);
	// The mode table now has time, hints and skips per group.
	expect(host.textContent).toContain("Average time");
	await done();
});

const typingMetrics = {
	characters: 40,
	typed: 40,
	correct: 38,
	incorrect: 2,
	corrected: 0,
	firstTryCorrect: 38,
	firstTryWrong: 2,
	deleted: 0,
	activeMs: 60_000,
	idleMs: 0,
	idleGaps: 0,
	cpm: 100,
	wpm5: null,
	accuracy: 0.95,
	completed: true,
	errorGraphemes: [],
};

test("a day with only a typing run or a card review counts for the streak, the days and the calendar", async () => {
	const { host, store, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on", "kanatype-results-streak": "on" },
	});
	await act(async () => {
		const now = Date.now();
		await store?.challenges.record({ textId: null, at: now, metrics: typingMetrics });
		const cards = await store?.cards.addMany([
			{ deck: [], tags: [], front: "犬", answers: ["dog"] },
		]);
		expect(cards?.added).toBe(1);
		const [card] = (await store?.cards.list()) ?? [];
		await store?.cardReviews.record({
			cardId: card.id,
			at: now - DAY,
			mode: "typed",
			result: 1,
			firstTry: true,
			hinted: false,
			timeMs: null,
		});
		notifyLearningDataChanged();
	});
	await settle();
	// There is no kana practice at all, and the page still has something to say.
	expect(host.querySelector('[role="tablist"]')).not.toBeNull();
	expect(tile(host, "Days practised")).toBe(
		"Days practised|2|With any practice, in this time window",
	);
	expect(tile(host, "Daily streak")).toBe("Daily streak|2|Days in a row · longest 2");
	expect(tile(host, "Typing runs")).toContain("1");
	expect(tile(host, "Card reviews")).toContain("1");
	expect(tile(host, "Kana and kanji answers")).toContain("0");
	expect(tile(host, "Time practised")).toContain("1 min");
	// The calendar lists both days.
	const calendarRows = host
		.querySelector("#results-calendar")
		?.parentElement?.querySelectorAll("details.results-table tbody tr");
	expect(calendarRows).toHaveLength(2);
	await openTab(host, "Kana and kanji");
	expect(host.textContent).toContain("No kana or kanji practice recorded yet.");
	await done();
});

test("the tabs follow the ARIA pattern: one tab stop, arrow keys move and select, the panel is named by its tab", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: history,
		tab: "Overview",
	});
	const tabs = () => [...host.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
	expect(host.querySelector('[role="tablist"]')?.getAttribute("aria-label")).toBe(
		"Parts of your results",
	);
	expect(tabs().map((tab) => tab.textContent)).toEqual([
		"Overview",
		"Kana and kanji",
		"Text",
		"Cards",
	]);
	expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual([
		"true",
		"false",
		"false",
		"false",
	]);
	expect(tabs().map((tab) => tab.tabIndex)).toEqual([0, -1, -1, -1]);
	const panel = host.querySelector('[role="tabpanel"]');
	expect(panel?.getAttribute("aria-labelledby")).toBe(tabs()[0].id);
	expect(tabs()[0].getAttribute("aria-controls")).toBe(panel?.id ?? null);
	const key = (name: string) =>
		act(async () => {
			tabs()
				.find((tab) => tab.getAttribute("aria-selected") === "true")
				?.dispatchEvent(
					new (
						globalThis.window as unknown as { KeyboardEvent: typeof KeyboardEvent }
					).KeyboardEvent("keydown", {
						key: name,
						bubbles: true,
						cancelable: true,
					}),
				);
		});
	await key("ArrowRight");
	expect(tabs().map((tab) => tab.getAttribute("aria-selected"))).toEqual([
		"false",
		"true",
		"false",
		"false",
	]);
	expect(host.querySelector("#results-insights, #results-trend")).not.toBeNull();
	await key("End");
	expect(tabs()[3].getAttribute("aria-selected")).toBe("true");
	await key("ArrowRight");
	expect(tabs()[0].getAttribute("aria-selected")).toBe("true");
	await key("ArrowLeft");
	expect(tabs()[3].getAttribute("aria-selected")).toBe("true");
	await key("Home");
	expect(tabs()[0].getAttribute("aria-selected")).toBe("true");
	await done();
});

test("the Cards tab shows the reviews, the score over time and the cards that need work", async () => {
	const { host, store, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
	});
	await act(async () => {
		await store?.cards.addMany([
			{ deck: [], tags: [], front: "犬", answers: ["dog"] },
			{ deck: [], tags: [], front: "水", answers: [] },
		]);
		const [dog, water] = (await store?.cards.list()) ?? [];
		const now = Date.now();
		const add = (cardId: string, result: number, mode: "typed" | "remembered", at: number) =>
			store?.cardReviews.record({
				cardId,
				at,
				mode,
				result,
				firstTry: true,
				hinted: false,
				timeMs: mode === "remembered" && result > 0 ? 1500 : null,
			});
		// Today: six reviews, enough for a point. Dog is missed three times, water known.
		for (let i = 0; i < 3; i++) await add(dog.id, 0, "typed", now - i);
		for (let i = 0; i < 3; i++) await add(water.id, 1, "remembered", now - 10 - i);
		// Yesterday: four reviews, too few for a point.
		for (let i = 0; i < 4; i++) await add(water.id, 1, "remembered", now - DAY - i);
		notifyLearningDataChanged();
	});
	await settle();
	await openTab(host, "Cards");
	expect(tile(host, "Reviews")).toBe("Reviews|10|Typed: 3 · I remember: 7 · Skipped: 0");
	expect(tile(host, "Average score")).toBe("Average score|70%|0% to 100% for each answer");
	// Seven timed answers are too few for an average.
	expect(tile(host, "Time to remember")).toBe(
		"Time to remember|Not enough practice yet: 7 of 10 answers",
	);
	expect(tile(host, "Days reviewed")).toContain("2");
	expect(tile(host, "Hints used")).toContain("0");
	// One day has enough reviews for a point; both days are in the table.
	const chart = host.querySelector("#results-cards-trend")?.parentElement;
	expect(chart?.querySelectorAll("svg circle")).toHaveLength(1);
	expect(chart?.querySelectorAll("details.results-table tbody tr")).toHaveLength(2);
	// Dog, missed every time, is the card to work on; water was never missed and is listed last.
	const hard = [...host.querySelectorAll(".results-hard li")].map((li) => li.textContent);
	expect(hard[0]).toBe("犬Average score: 0% · Reviews: 3");
	expect(hard[1]).toBe("水Average score: 100% · Reviews: 7");
	// Deleting a card keeps its reviews but drops it from the list.
	await act(async () => {
		const [dog] = (await store?.cards.list()) ?? [];
		await store?.cards.remove(dog.id);
		notifyLearningDataChanged();
	});
	await settle();
	expect(tile(host, "Reviews")).toContain("10");
	expect([...host.querySelectorAll(".results-hard li")].map((li) => li.textContent)).toEqual([
		"水Average score: 100% · Reviews: 7",
	]);
	await done();
});

test("with no card reviews the Cards tab says how they get here", async () => {
	const { host, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
		seed: history,
		tab: "Cards",
	});
	expect(host.textContent).toContain("No card revision in this window.");
	expect(host.querySelector(".results-hard")).toBeNull();
	await done();
});

test("the Text and Cards tabs have remarks of their own, only when the data is clear", async () => {
	const { host, store, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
	});
	await act(async () => {
		const now = Date.now();
		// Four runs, a character missed in three of them.
		for (let i = 0; i < 4; i++) {
			await store?.challenges.record({
				textId: null,
				at: now - i * 1000,
				metrics: {
					...typingMetrics,
					errorGraphemes: i < 3 ? [{ grapheme: "け", count: 2 }] : [],
				},
			});
		}
		await store?.cards.addMany([{ deck: [], tags: [], front: "犬", answers: ["dog"] }]);
		const [dog] = (await store?.cards.list()) ?? [];
		const review = (result: number, at: number) =>
			store?.cardReviews.record({
				cardId: dog.id,
				at,
				mode: "typed",
				result,
				firstTry: true,
				hinted: false,
				timeMs: null,
			});
		for (let i = 0; i < 3; i++) await review(0.2, now - 40 * DAY - i);
		for (let i = 0; i < 3; i++) await review(0.9, now - i);
		notifyLearningDataChanged();
	});
	await settle();
	await openTab(host, "Text");
	expect(host.querySelector("#results-text-insights")?.parentElement?.textContent).toContain(
		"You often get け wrong the first time: in 3 of your 4 runs.",
	);
	await openTab(host, "Cards");
	expect(host.querySelector("#results-cards-insights")?.parentElement?.textContent).toContain(
		"You know the card “犬” better now: 20% before, 90% now.",
	);
	// A wider window has no earlier period to compare with: the card remark goes, the miss stays.
	await click(host, "All time");
	expect(host.querySelector("#results-cards-insights")?.parentElement?.textContent).toContain(
		"No clear patterns yet",
	);
	await done();
});
