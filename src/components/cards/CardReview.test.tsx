import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { type CardLibrary, createMemoryCardLibrary } from "@/lib/cards/library";
import type { CardReviewInput, CardReviewLog } from "@/lib/storage/cardReviewLog";
import CardReview from "./CardReview";

const browserGlobals = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"HTMLInputElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
] as const;

async function withReview(
	library: CardLibrary,
	recording: boolean,
	check: (host: HTMLElement, win: Window) => Promise<void>,
	reviews: CardReviewLog | null = null,
) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = browserGlobals.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/" });
	Object.assign(globalThis, {
		window,
		document: window.document,
		navigator: window.navigator,
		localStorage: window.localStorage,
		HTMLElement: window.HTMLElement,
		HTMLInputElement: window.HTMLInputElement,
		Node: window.Node,
		Event: window.Event,
		IS_REACT_ACT_ENVIRONMENT: true,
	});
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	const cards = await library.list();
	try {
		await act(async () => {
			root.render(
				<LanguageProvider initialLanguage="en">
					<MemoryRouter>
						<CardReview
							cards={cards}
							library={library}
							reviews={reviews}
							recording={recording}
							onExit={() => {}}
						/>
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		await check(host, window);
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
}

async function type(window: Window, input: HTMLInputElement, value: string) {
	const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
	await act(async () => {
		setter?.call(input, value);
		input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
	});
}
// A button may carry a key hint after its label ("Next cardEnter"), so match the start.
const button = (host: HTMLElement, text: string) =>
	[...host.querySelectorAll("button")].find((b) =>
		b.textContent?.trim().startsWith(text),
	) as HTMLButtonElement;
const input = (host: HTMLElement) => host.querySelector("#review-typed") as HTMLInputElement;
const click = (el: HTMLElement) => act(async () => el.click());
const press = (win: Window, target: Element, key: string, init: object = {}, phase = "keydown") =>
	act(async () => {
		target.dispatchEvent(
			new win.KeyboardEvent(phase, {
				key,
				bubbles: true,
				cancelable: true,
				...init,
			}) as unknown as Event,
		);
	});

const library = async (front: string, answers: string[]) => {
	const lib = createMemoryCardLibrary();
	await lib.addMany([{ deck: [], tags: [], front, answers }]);
	return lib;
};

test("a typed answer is checked, shown with the back, and the session ends with a summary", async () => {
	const lib = await library("犬", ["dog"]);
	await withReview(lib, false, async (host, win) => {
		expect(host.textContent).toContain("Card 1 of 2");
		await type(win, input(host), "dog");
		await click(button(host, "Check"));
		expect(host.textContent).toContain("Correct.");
		expect(host.textContent).toContain("Score 100%");
		expect(host.textContent).toContain("Answer: dog");
		await click(button(host, "Next card"));
		expect(host.textContent).toContain("Card 2 of 2");
		await type(win, input(host), "banana");
		await click(button(host, "Check"));
		expect(host.textContent).toContain("Not quite.");
		expect(host.textContent).toContain("You typed: banana");
		await click(button(host, "Next card"));
		expect(host.textContent).toContain("Session complete.");
		expect(host.textContent).toContain("2 answers · average score 50%");
		expect(host.querySelector(".review-weak")?.textContent).toBe("犬");
	});
});

test("a hint is free to ask for but caps the score at 50%", async () => {
	const lib = await library("犬", ["dog"]);
	await withReview(lib, false, async (host, win) => {
		await click(button(host, "Show a hint"));
		expect(host.textContent).toContain("Hint: ·o·");
		expect(host.textContent).toContain("shows about 30% of the answer");
		expect(host.textContent).toContain("most this card can score is 50%");
		await type(win, input(host), "dog");
		await click(button(host, "Check"));
		expect(host.textContent).toContain("Score 50%");
		expect(host.textContent).toContain("Correct, with a hint.");
	});
});

test("a front-only card is answered yes or no, with the timing disclosed", async () => {
	const lib = await library("水", []);
	await withReview(lib, false, async (host) => {
		expect(host.textContent).toContain("The time you take is measured");
		await click(button(host, "I remember"));
		expect(host.textContent).toContain("Card 2 of 2");
		await click(button(host, "I don't remember"));
		expect(host.textContent).toContain("average score 50%");
	});
});

test("skipping reveals the back and scores 0", async () => {
	const lib = await library("犬", ["dog", "hound"]);
	await withReview(lib, false, async (host) => {
		await click(button(host, "I don't know"));
		expect(host.textContent).toContain("Skipped.");
		expect(host.textContent).toContain("Score 0%");
		expect(host.textContent).toContain("Accepted answers: dog | hound");
	});
});

test("how well a card is known is saved only when history is recorded", async () => {
	const off = await library("犬", ["dog"]);
	await withReview(off, false, async (host, win) => {
		expect(host.textContent).toContain("History is off");
		await type(win, input(host), "dog");
		await click(button(host, "Check"));
	});
	expect((await off.list())[0].memory.seen).toBe(0);

	const on = await library("犬", ["dog"]);
	await withReview(on, true, async (host, win) => {
		expect(host.textContent).toContain("is kept on this device");
		await type(win, input(host), "dog");
		await click(button(host, "Check"));
	});
	const [saved] = await on.list();
	expect(saved.memory.seen).toBe(1);
	expect(saved.memory.strength).toBeGreaterThan(0);
});

test("a deck with no cards says so instead of asking nothing", async () => {
	const lib = createMemoryCardLibrary();
	await withReview(lib, false, async (host) => {
		expect(host.textContent).toContain("There are no cards to revise.");
	});
});

test("front-only cards are answered with Z and X, no mouse needed", async () => {
	const lib = await library("水", []);
	await withReview(lib, false, async (host, win) => {
		expect(host.textContent).toContain("Keys: Z I remember");
		await press(win, host, "z");
		expect(host.textContent).toContain("Card 2 of 2");
		await press(win, host, "X");
		expect(host.textContent).toContain("Session complete.");
		expect(host.textContent).toContain("average score 50%");
	});
});

test("Z and X do nothing with Ctrl held, or while typing in a field", async () => {
	const lib = await library("犬", ["dog"]);
	await withReview(lib, false, async (host, win) => {
		await type(win, input(host), "x");
		await press(win, input(host), "x");
		expect(host.textContent).toContain("Card 1 of 2");
		expect(input(host).value).toBe("x");
	});
	const simple = await library("水", []);
	await withReview(simple, false, async (host, win) => {
		await press(win, host, "z", { ctrlKey: true });
		expect(host.textContent).toContain("Card 1 of 2");
	});
});

test("holding Tab shows the hint while it is down, hides it on release, and still counts as a hint", async () => {
	const lib = await library("犬", ["strawberry"]);
	await withReview(lib, false, async (host, win) => {
		expect(host.textContent).not.toContain("Hint:");
		await press(win, input(host), "Tab");
		expect(host.textContent).toContain("Hint: ·t···b··r·");
		await press(win, input(host), "Tab", {}, "keyup");
		expect(host.textContent).not.toContain("Hint: ·t");
		await type(win, input(host), "strawberry");
		await press(win, input(host), "Enter");
		await click(button(host, "Check"));
		expect(host.textContent).toContain("Score 50%");
		expect(host.textContent).toContain("Correct, with a hint.");
	});
});

test("Shift+Enter skips, and Enter then moves on to the next card", async () => {
	const lib = await library("犬", ["dog"]);
	await withReview(lib, false, async (host, win) => {
		await press(win, input(host), "Enter", { shiftKey: true });
		expect(host.textContent).toContain("Skipped.");
		await press(win, host, "Enter");
		expect(host.textContent).toContain("Card 2 of 2");
	});
});

test("Z and X are found by their place on the keyboard too, for kana input and Japanese layouts", async () => {
	const lib = await library("水", []);
	await withReview(lib, false, async (host, win) => {
		await press(win, host, "ず", { code: "KeyZ" });
		expect(host.textContent).toContain("Card 2 of 2");
		await press(win, host, "ん", { code: "KeyX" });
		expect(host.textContent).toContain("Session complete.");
		expect(host.textContent).toContain("average score 50%");
	});
});

test("Y and N no longer answer a front-only card", async () => {
	const lib = await library("水", []);
	await withReview(lib, false, async (host, win) => {
		await press(win, host, "y");
		await press(win, host, "n");
		expect(host.textContent).toContain("Card 1 of 2");
	});
});

/** A review log that only collects what it is given. */
function collector() {
	const rows: CardReviewInput[] = [];
	const log: CardReviewLog = {
		async record(input) {
			rows.push(input);
			return { ...input, id: String(rows.length) };
		},
		list: async () => [],
		count: async () => rows.length,
		times: async () => [],
		purgeBefore: async () => 0,
	};
	return { rows, log };
}

test("every answer is one line of history, only when history is recorded", async () => {
	const lib = createMemoryCardLibrary();
	await lib.addMany([
		{ deck: [], tags: [], front: "犬", answers: ["dog"] },
		{ deck: [], tags: [], front: "水", answers: [] },
	]);
	const off = collector();
	await withReview(
		lib,
		false,
		async (host, win) => {
			if (input(host)) {
				await type(win, input(host), "dog");
				await click(button(host, "Check"));
				await click(button(host, "Next card"));
			} else {
				await click(button(host, "I remember"));
			}
		},
		off.log,
	);
	expect(off.rows).toEqual([]);

	const on = collector();
	await withReview(
		lib,
		true,
		async (host, win) => {
			for (let n = 0; n < 4; n++) {
				if (host.textContent?.includes("Session complete.")) break;
				if (input(host)) {
					await click(button(host, "Show a hint"));
					await type(win, input(host), "dog");
					await click(button(host, "Check"));
					await click(button(host, "Next card"));
				} else {
					await click(button(host, n < 2 ? "I remember" : "I don't remember"));
				}
			}
		},
		on.log,
	);
	expect(on.rows.length).toBe(4);
	for (const row of on.rows) {
		expect(Object.keys(row).sort()).toEqual(
			["at", "cardId", "firstTry", "hinted", "mode", "result", "timeMs"].sort(),
		);
	}
	const typed = on.rows.filter((row) => row.mode === "typed");
	expect(typed.length).toBeGreaterThan(0);
	for (const row of typed) {
		expect(row.hinted).toBe(true);
		expect(row.result).toBe(0.5);
		expect(row.timeMs).toBeNull();
	}
	// Per card: the first answer is a first try, a repeat of that card in this review is not.
	const byCard = new Map<string, boolean[]>();
	for (const row of on.rows)
		byCard.set(row.cardId ?? "", [...(byCard.get(row.cardId ?? "") ?? []), row.firstTry]);
	for (const flags of byCard.values()) expect(flags).toEqual(flags.map((_, i) => i === 0));
	// Only a yes to a front-only card has a time.
	for (const row of on.rows.filter((r) => r.mode === "remembered")) {
		expect(row.timeMs !== null).toBe(row.result > 0);
	}
});

test("a skipped card is recorded as skipped, scored 0, with no time", async () => {
	const lib = await library("犬", ["dog"]);
	const on = collector();
	await withReview(
		lib,
		true,
		async (host) => {
			await click(button(host, "I don't know"));
		},
		on.log,
	);
	expect(on.rows).toHaveLength(1);
	expect(on.rows[0]).toMatchObject({ mode: "skipped", result: 0, timeMs: null, firstTry: true });
});

test("every button of a revise run carries an icon, and the names are unchanged", async () => {
	const hasIcon = (host: HTMLElement, text: string) =>
		button(host, text)?.querySelector('svg[aria-hidden="true"]') !== null;
	const typed = await library("犬", ["dog"]);
	await withReview(typed, false, async (host, win) => {
		for (const name of ["Stop", "Check", "Show a hint", "I don't know"]) {
			expect(button(host, name), name).toBeTruthy();
			expect(hasIcon(host, name), name).toBe(true);
		}
		await type(win, input(host), "dog");
		await click(button(host, "Check"));
		expect(hasIcon(host, "Next card")).toBe(true);
		await click(button(host, "Next card"));
		await click(button(host, "I don't know"));
		await click(button(host, "Next card"));
		expect(hasIcon(host, "Revise again")).toBe(true);
		expect(hasIcon(host, "Back to my cards")).toBe(true);
	});
	const simple = await library("水", []);
	await withReview(simple, false, async (host) => {
		expect(hasIcon(host, "I remember")).toBe(true);
		expect(hasIcon(host, "I don't remember")).toBe(true);
	});
	await withReview(createMemoryCardLibrary(), false, async (host) => {
		expect(hasIcon(host, "Back to my cards")).toBe(true);
	});
});

test("with a phone's keyboard up the page scrolls until Check, Hint and Skip show in full", async () => {
	const lib = await library("犬", ["dog"]);
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = ["matchMedia", "screen", "visualViewport"].map((k) => [k, scope[k]] as const);
	const scrolled: unknown[] = [];
	const viewport = Object.assign(new EventTarget(), { height: 400, offsetTop: 0 });
	Object.assign(globalThis, {
		matchMedia: () => ({ matches: true }),
		screen: { height: 800 },
		visualViewport: viewport,
	});
	try {
		await withReview(lib, false, async (host, win) => {
			const row = () => host.querySelector(".review-actions") as HTMLElement;
			const proto = win.HTMLElement.prototype as unknown as Record<string, unknown>;
			proto.getBoundingClientRect = () => ({ bottom: 450 });
			proto.scrollIntoView = function (this: HTMLElement, options: unknown) {
				if (this === row()) scrolled.push(options);
			};
			await click(button(host, "Show a hint"));
			await act(async () => new Promise((resolve) => setTimeout(resolve, 200)));
			expect(scrolled).toEqual([{ block: "end", behavior: "auto" }]);
		});
	} finally {
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
});
