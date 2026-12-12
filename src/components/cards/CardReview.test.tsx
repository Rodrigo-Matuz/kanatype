import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { type CardLibrary, createMemoryCardLibrary } from "@/lib/cards/library";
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
		expect(host.textContent).toContain("The back: dog");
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
		expect(host.textContent).toContain("There are no cards to review.");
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
