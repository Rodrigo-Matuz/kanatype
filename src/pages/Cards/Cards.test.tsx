import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import App from "@/app/App";
import {
	memoryCardLibraryForTests,
	resetMemoryCardLibraryForTests,
} from "@/hooks/storage/useCardServices";
import { resetMemoryLibraryForTests } from "@/hooks/storage/useTextServices";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { notifyLibraryChanged } from "@/lib/storage/changes";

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

afterEach(() => {
	resetMemoryCardLibraryForTests();
	resetMemoryLibraryForTests();
});

type Entry = string | { pathname: string; state?: unknown };

async function withCards(
	check: (host: HTMLElement, win: Window) => Promise<void>,
	entry: Entry = "/cards",
	language: "en" | "pt-BR" = "en",
) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = browserGlobals.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/cards" });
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
	try {
		await act(async () => {
			root.render(
				<LanguageProvider initialLanguage={language}>
					<MemoryRouter initialEntries={[entry]}>
						<App />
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

/** Types into a React-controlled input the way a user does. */
async function type(window: Window, input: HTMLInputElement | HTMLTextAreaElement, value: string) {
	const proto =
		input.tagName === "TEXTAREA" ? window.HTMLTextAreaElement : window.HTMLInputElement;
	const setter = Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set;
	await act(async () => {
		setter?.call(input, value);
		input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
	});
}

const field = (host: HTMLElement, label: string) => {
	const wanted = [...host.querySelectorAll("label")].find((l) =>
		l.textContent?.startsWith(label),
	);
	return host.querySelector<HTMLInputElement>(
		`#${wanted?.getAttribute("for")}`,
	) as HTMLInputElement;
};
const button = (host: HTMLElement, text: string) =>
	[...host.querySelectorAll("button")].find((b) =>
		b.textContent?.trim().startsWith(text),
	) as HTMLButtonElement;
/** A button whose whole label is exactly this (the mode "Edition" also starts with "Edit"). */
const exact = (host: HTMLElement, text: string) =>
	[...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === text);
/** The presenter's position, as it reads: the number in the box and the "of N" after it. */
const placed = (host: HTMLElement) =>
	`Card ${host.querySelector<HTMLInputElement>(".present-jump")?.value} ${host.querySelector(".present-progress span")?.textContent}`;
/** Opens the Add a card window, adds one card, and closes the window with Done. */
async function addCard(host: HTMLElement, win: Window, front: string, answer?: string) {
	await click(button(host, "Add a card"));
	const dialog = host.querySelector("[role=dialog]") as HTMLElement;
	await type(win, field(dialog, "Question"), front);
	if (answer) await type(win, field(dialog, "Answer"), answer);
	await click(button(dialog, "Add card"));
	await click(button(dialog, "Done"));
}
const click = (el: Element | undefined | null) => act(async () => (el as HTMLElement).click());
const mode = (host: HTMLElement, name: string) =>
	click([...host.querySelectorAll(".cards-modes button")].find((b) => b.textContent === name));
const press = (win: Window, target: Element, key: string, code = "") =>
	act(async () => {
		target.dispatchEvent(
			new win.KeyboardEvent("keydown", {
				key,
				code,
				bubbles: true,
				cancelable: true,
			}) as unknown as Event,
		);
	});
const text = (host: HTMLElement) => host.textContent ?? "";

/** The example cards, added from the empty page. */
const withExamples = async (host: HTMLElement) => click(button(host, "Try the example cards"));

test("one large way in comes first, above the heading: Type a text", async () => {
	await withCards(async (host) => {
		const main = host.querySelector("main") as HTMLElement;
		expect(main.firstElementChild?.classList.contains("start-actions")).toBe(true);
		const starts = [...main.querySelectorAll(".start-action-title")].map(
			(el) => el.textContent,
		);
		expect(starts).toEqual(["Type a text"]);
		expect((main.querySelector(".start-action") as HTMLButtonElement).disabled).toBe(false);
	});
});

test("with no cards, a friendly page offers the examples first, or a first card of your own", async () => {
	await withCards(async (host) => {
		expect(host.querySelector(".cards-empty h2")?.textContent).toBe("No cards yet.");
		expect(text(host)).toContain("Add your first one, or try the example cards.");
		await withExamples(host);
		expect(host.querySelector(".cards-empty")).toBeNull();
		expect(host.querySelector(".present-front")?.textContent).toBe("ねこ");
	});
});

test("or start with a card of your own", async () => {
	await withCards(async (host) => {
		await click(button(host, "Add my first card"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		expect(dialog.querySelector("h2")?.textContent).toBe("Add a card");
		expect(host.querySelector(".edit-actions")).toBeTruthy();
	});
});

test("the three modes are named, and the page opens on Presentation once there are cards", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		const modes = [...host.querySelectorAll(".cards-modes button")];
		expect(modes.map((b) => b.textContent)).toEqual(["Revise", "Presentation", "Edition"]);
		expect(modes.map((b) => b.getAttribute("aria-pressed"))).toEqual([
			"false",
			"true",
			"false",
		]);
	});
});

test("Presentation is read-only: one card, answers shown, Space or a tap hides them, arrows and buttons move", async () => {
	await withCards(async (host, win) => {
		await withExamples(host);
		// Nothing here changes a card.
		for (const label of [
			"Edit",
			"Delete",
			"Add a card",
			"Add card",
			"Add cards from a file",
			"Add many at once",
		]) {
			expect(exact(host, label), label).toBeUndefined();
		}
		expect(host.querySelector("textarea, input[type=file], form")).toBeNull();

		expect(placed(host)).toBe("Card 1 of 65");
		expect(host.querySelector(".present-front")?.textContent).toBe("ねこ");
		// Answers are shown by default.
		expect(host.querySelector(".present-answer")?.textContent).toBe("cat  ·  neko");
		// A tap hides every answer; the choice stays while moving between cards.
		await click(host.querySelector(".present-card"));
		expect(text(host.querySelector(".present-answer") as HTMLElement)).toBe(
			"Tap the card to show the answer",
		);
		await press(win, host, "ArrowRight");
		expect(placed(host)).toBe("Card 2 of 65");
		expect(host.querySelector(".present-front")?.textContent).toBe("いぬ");
		expect(text(host.querySelector(".present-answer") as HTMLElement)).toContain(
			"Tap the card",
		);
		await press(win, host, " ");
		expect(host.querySelector(".present-answer")?.textContent).toBe("dog  ·  inu");
		await press(win, host, "ArrowLeft");
		expect(host.querySelector(".present-answer")?.textContent).toBe("cat  ·  neko");
		await click(button(host, "Previous"));
		expect(placed(host)).toBe("Card 65 of 65");
		expect(host.querySelector(".present-answer")?.textContent).toBeTruthy();
		await click(button(host, "Next"));
		expect(placed(host)).toBe("Card 1 of 65");
		// Space hides them all again, on every card.
		await press(win, host, " ");
		expect(text(host.querySelector(".present-answer") as HTMLElement)).toContain(
			"Tap the card",
		);
	});
});

test("a card with no answer says so when tapped, and the folder choice narrows the cards", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		const select = host.querySelector(".folder-select select") as HTMLSelectElement;
		const options = [...select.options].map((o) => o.textContent);
		expect(options[0]).toBe("All my cards (65)");
		expect(options).toContain("Examples › No answer (5)");
		const setter = Object.getOwnPropertyDescriptor(
			(host.ownerDocument.defaultView as unknown as Window).HTMLSelectElement.prototype,
			"value",
		)?.set;
		await act(async () => {
			setter?.call(select, "Examples::No answer");
			select.dispatchEvent(new Event("change", { bubbles: true }));
		});
		expect(placed(host)).toBe("Card 1 of 5");
		expect(host.querySelector(".present-answer")?.textContent).toBe("No answer on this card");
	});
});

test("Revise: the tab shows how many cards are ready, and Start revising begins a session", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		await mode(host, "Revise");
		expect(host.querySelector("#cards-revise")?.textContent).toBe("65 cards ready");
		expect(button(host, "Start revising")).toBeTruthy();
		expect(host.querySelector(".review")).toBeNull();
		await click(button(host, "Start revising"));
		expect(text(host)).toContain("Card 1 of 20");
		// A session has no editing controls and no distractions: the start buttons are gone.
		expect(host.querySelector(".start-actions")).toBeNull();
		for (const label of ["Edit", "Delete", "Add card"])
			expect(exact(host, label), label).toBeUndefined();
		await click(button(host, "Stop"));
		expect(host.querySelector(".present-front")).toBeTruthy();
	});
});

test("Revise: switching to the tab, then Start revising, runs a session; leaving it ends it", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		await mode(host, "Revise");
		await click(button(host, "Start revising"));
		expect(text(host)).toContain("Card 1 of 20");
		await mode(host, "Edition");
		expect(host.querySelector(".review")).toBeNull();
		expect(host.querySelector(".edit-actions")).toBeTruthy();
	});
});

test("Type a text opens the Text page", async () => {
	await withCards(async (host) => {
		await click(host.querySelector(".start-action"));
		expect(host.querySelector(".cards-main")).toBeNull();
		expect(host.querySelector(".start-actions")).toBeTruthy();
		expect(host.querySelector("h1")?.textContent).not.toBe("Practice with your own cards.");
	});
});

test("Edition: adding a card and adding many are two plain buttons that open a window", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		const actions = [...host.querySelectorAll(".edit-actions button")].map(
			(b) => b.textContent,
		);
		expect(actions).toEqual(["Add a card", "Add many at once"]);
		expect(host.querySelector("form, details.add-many, textarea")).toBeNull();
		expect(host.querySelector("[role=dialog]")).toBeNull();

		await click(button(host, "Add a card"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		expect(dialog.querySelector("h2")?.textContent).toBe("Add a card");
		expect(host.ownerDocument.activeElement).toBe(field(dialog, "Question"));
		// Folder and labels are tucked under "More options".
		const more = dialog.querySelector("details.form-more") as HTMLDetailsElement;
		expect(more.open).toBe(false);

		await type(win, field(dialog, "Question"), "犬");
		await type(win, field(dialog, "Answer"), "dog | hound");
		await type(win, field(dialog, "Folder"), "Japanese::Animals");
		await type(win, field(dialog, "Labels"), "N5");
		await click(button(dialog, "Add card"));
		// The window stays open for the next card: the fields are empty again.
		expect(host.querySelector("[role=dialog]")).toBeTruthy();
		expect(field(dialog, "Question").value).toBe("");
		expect(host.ownerDocument.activeElement).toBe(field(dialog, "Question"));
		await click(button(dialog, "Done"));
		expect(host.querySelector("[role=dialog]")).toBeNull();

		const rows = [...host.querySelectorAll(".card-list .text-row")];
		expect(rows).toHaveLength(1);
		expect(rows[0].textContent).toContain("犬");
		expect(rows[0].textContent).toContain("dog | hound");
		expect(rows[0].textContent).toContain("Japanese › Animals");
		expect(rows[0].textContent).toContain("#n5");
		const folders = [...host.querySelectorAll(".deck-pick")].map((el) => el.textContent);
		expect(folders).toEqual(["All my cards1", "Japanese1", "Animals1"]);
	});
});

test("Edition: a card with no answer, and the same card twice", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await addCard(host, win, "猫");
		expect(host.querySelector(".card-list")?.textContent).toContain("No answer needed");
		await click(button(host, "Add a card"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		await type(win, field(dialog, "Question"), "猫");
		await click(button(dialog, "Add card"));
		expect(host.querySelectorAll(".card-list .text-row")).toHaveLength(1);
		expect(text(host)).toContain("You already have that card.");
	});
});

test("Edition: Edit opens a window with the card; saving changes the card, and deleting asks first", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await addCard(host, win, "犬", "dog");
		expect(host.querySelector("[role=dialog]")).toBeNull();
		await click(host.querySelector(".card-list [aria-label^='Edit']"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		expect(dialog).toBeTruthy();
		expect(dialog.getAttribute("aria-modal")).toBe("true");
		expect(text(dialog.querySelector("h2") as HTMLElement)).toBe("Edit the card");
		expect(field(dialog, "Question").value).toBe("犬");
		await type(win, field(dialog, "Answer"), "dog | puppy");
		await click(button(dialog, "Save changes"));
		expect(host.querySelector("[role=dialog]")).toBeNull();
		expect(host.querySelector(".card-list")?.textContent).toContain("dog | puppy");
		await click(host.querySelector(".card-list [aria-label^='Delete']"));
		expect(text(host)).toContain("Delete this card?");
		await click(button(host, "Keep it"));
		expect(host.querySelectorAll(".card-list .text-row")).toHaveLength(1);
		await click(host.querySelector(".card-list [aria-label^='Delete']"));
		await click(button(host, "Delete it"));
		expect(host.querySelectorAll(".card-list .text-row")).toHaveLength(0);
	});
});

test("the edit window closes on Cancel, Escape or a click outside, and changes nothing", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await addCard(host, win, "犬", "dog");
		const open = async () => {
			await click(host.querySelector(".card-list [aria-label^='Edit']"));
			return host.querySelector("[role=dialog]") as HTMLElement;
		};
		let dialog = await open();
		await type(win, field(dialog, "Answer"), "cat");
		await click(button(dialog, "Cancel"));
		expect(host.querySelector("[role=dialog]")).toBeNull();
		dialog = await open();
		await press(win, dialog, "Escape");
		expect(host.querySelector("[role=dialog]")).toBeNull();
		dialog = await open();
		await act(async () => {
			const backdrop = host.querySelector(".dialog-backdrop") as HTMLElement;
			backdrop.dispatchEvent(
				new win.Event("pointerdown", { bubbles: true }) as unknown as Event,
			);
		});
		expect(host.querySelector("[role=dialog]")).toBeNull();
		expect(host.querySelector(".card-list")?.textContent).toContain("dog");
		expect(host.querySelector(".card-list")?.textContent).not.toContain("cat");
	});
});

test("the edit window opens on the question, keeps Tab inside, and hands focus back when it closes", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await addCard(host, win, "犬");
		const opener = host.querySelector(".card-list [aria-label^='Edit']") as HTMLElement;
		opener.focus();
		await click(opener);
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		expect(host.ownerDocument.activeElement).toBe(field(dialog, "Question"));
		const buttons = [...dialog.querySelectorAll<HTMLElement>("button")];
		const last = buttons[buttons.length - 1];
		last.focus();
		const tab = new win.KeyboardEvent("keydown", {
			key: "Tab",
			bubbles: true,
			cancelable: true,
		}) as unknown as KeyboardEvent;
		await act(async () => {
			last.dispatchEvent(tab);
		});
		expect(tab.defaultPrevented).toBe(true);
		expect(dialog.contains(host.ownerDocument.activeElement)).toBe(true);
		await press(win, dialog, "Escape");
		expect(host.querySelector("[role=dialog]")).toBeNull();
		expect(host.ownerDocument.activeElement?.getAttribute("aria-label")).toBe(
			opener.getAttribute("aria-label"),
		);
	});
});

test("Presentation: the arrow keys move cards even right after choosing a folder", async () => {
	await withCards(async (host, win) => {
		await withExamples(host);
		const select = host.querySelector(".folder-select select") as HTMLSelectElement;
		select.focus();
		const first = host.querySelector(".present-front")?.textContent;
		const events: KeyboardEvent[] = [];
		for (const key of ["ArrowRight", "ArrowRight", "ArrowLeft"]) {
			const event = new win.KeyboardEvent("keydown", {
				key,
				bubbles: true,
				cancelable: true,
			}) as unknown as KeyboardEvent;
			events.push(event);
			await act(async () => {
				select.dispatchEvent(event);
			});
		}
		expect(placed(host)).toBe("Card 2 of 65");
		expect(host.querySelector(".present-front")?.textContent).not.toBe(first);
		// The folder list did not also change, because the arrow was taken by the cards.
		expect(events.every((event) => event.defaultPrevented)).toBe(true);
		expect(select.value).toBe("");
		// Up and Down still belong to the list.
		const down = new win.KeyboardEvent("keydown", {
			key: "ArrowDown",
			bubbles: true,
			cancelable: true,
		}) as unknown as KeyboardEvent;
		await act(async () => {
			select.dispatchEvent(down);
		});
		expect(down.defaultPrevented).toBe(false);
		expect(placed(host)).toBe("Card 2 of 65");
	});
});

test("Presentation: jump ten at a time, to either end, to a typed number or along the slider", async () => {
	await withCards(async (host, win) => {
		await withExamples(host);
		await press(win, host, "ArrowDown");
		expect(placed(host)).toBe("Card 11 of 65");
		await press(win, host, "ArrowDown");
		await press(win, host, "ArrowDown");
		expect(placed(host)).toBe("Card 31 of 65");
		await press(win, host, "ArrowUp");
		expect(placed(host)).toBe("Card 21 of 65");
		await press(win, host, ">");
		expect(placed(host)).toBe("Card 65 of 65");
		// A long jump stops at the end; it does not wrap.
		await press(win, host, "ArrowDown");
		expect(placed(host)).toBe("Card 65 of 65");
		await press(win, host, "<");
		expect(placed(host)).toBe("Card 1 of 65");
		await press(win, host, "ArrowUp");
		expect(placed(host)).toBe("Card 1 of 65");

		await click(host.querySelector("[aria-label='Forward 10 cards']"));
		expect(placed(host)).toBe("Card 11 of 65");
		await click(host.querySelector("[aria-label='Back 10 cards']"));
		expect(placed(host)).toBe("Card 1 of 65");
		expect(
			(host.querySelector("[aria-label='Back 10 cards']") as HTMLButtonElement).disabled,
		).toBe(true);

		const box = host.querySelector(".present-jump") as HTMLInputElement;
		await type(win, box, "42");
		expect(placed(host)).toBe("Card 42 of 65");
		// Not a card: the card stays where it was, and leaving the box shows where it is.
		await type(win, box, "900");
		expect(host.querySelector<HTMLInputElement>(".present-jump")?.value).toBe("900");
		await act(async () =>
			box.dispatchEvent(new win.Event("focusout", { bubbles: true }) as unknown as Event),
		);
		expect(host.querySelector<HTMLInputElement>(".present-jump")?.value).toBe("42");

		const slider = host.querySelector(".present-slider") as HTMLInputElement;
		expect(slider.max).toBe("65");
		await type(win, slider, "7");
		expect(placed(host)).toBe("Card 7 of 65");
		// Typing a number never fights the arrow keys: they stay with the box while it has focus.
		box.focus();
		await press(win, box, "ArrowRight");
		expect(placed(host)).toBe("Card 7 of 65");
	});
});

test("Presentation: a single card has nothing to jump to", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await addCard(host, win, "犬");
		await mode(host, "Presentation");
		expect(host.querySelector(".present-scrub")).toBeNull();
		expect((host.querySelector(".present-jump") as HTMLInputElement).disabled).toBe(true);
	});
});

test("card text size: smaller and larger buttons scale the card, and the choice is remembered", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		const scale = () =>
			(host.querySelector(".present") as HTMLElement).style.getPropertyValue("--card-scale");
		expect(scale()).toBe("1");
		await click(host.querySelector("[aria-label='Larger text']"));
		expect(scale()).toBe("1.3");
		await click(host.querySelector("[aria-label='Larger text']"));
		expect(scale()).toBe("1.7");
		expect(
			(host.querySelector("[aria-label='Larger text']") as HTMLButtonElement).disabled,
		).toBe(true);
		expect(window.localStorage.getItem("kanatype-card-size")).toBe("4");
		await click(host.querySelector("[aria-label='Smaller text']"));
		await click(host.querySelector("[aria-label='Smaller text']"));
		await click(host.querySelector("[aria-label='Smaller text']"));
		await click(host.querySelector("[aria-label='Smaller text']"));
		expect(scale()).toBe("0.3");
		expect(
			(host.querySelector("[aria-label='Smaller text']") as HTMLButtonElement).disabled,
		).toBe(true);
		// Back to normal leaves nothing stored.
		await click(host.querySelector("[aria-label='Larger text']"));
		await click(host.querySelector("[aria-label='Larger text']"));
		expect(window.localStorage.getItem("kanatype-card-size")).toBeNull();
	});
});

test("Revise shows the same text size buttons, and a larger size applies to the question", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		await mode(host, "Revise");
		await click(button(host, "Start revising"));
		const review = host.querySelector(".review") as HTMLElement;
		expect(review.style.getPropertyValue("--card-scale")).toBe("1");
		await click(review.querySelector("[aria-label='Larger text']"));
		expect(review.style.getPropertyValue("--card-scale")).toBe("1.3");
		expect(host.querySelector(".review-front")?.textContent).toBeTruthy();
		window.localStorage.removeItem("kanatype-card-size");
	});
});

test("Edition: an empty question cannot be added", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await click(button(host, "Add a card"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		await type(win, field(dialog, "Question"), " ");
		expect(button(dialog, "Add card").disabled).toBe(true);
	});
});

test("Edition: row actions name the card they act on, so they stay clear as icons", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await addCard(host, win, "犬");
		const row = host.querySelector(".card-list .text-row") as HTMLElement;
		const labels = [...row.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
		expect(labels).toEqual(["Edit the card 犬", "Delete the card 犬"]);
		expect(row.querySelectorAll(".icon-action svg")).toHaveLength(2);
	});
});

test("Edition: many at once, from the examples or a pasted list, with the lines that could not be read", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await click(button(host, "Add many at once"));
		expect(text(host.querySelector("[role=dialog] h2") as HTMLElement)).toBe(
			"Add many at once",
		);
		await click(button(host, "Try the example cards"));
		expect([...host.querySelectorAll(".deck-pick")].map((el) => el.textContent)).toEqual([
			"All my cards65",
			"Examples65",
			"Hiragana words20",
			"Kanji words20",
			"Katakana words20",
			"No answer5",
		]);
		// Once the examples are in, the offer goes away instead of staying to say "already added".
		expect(button(host, "Try the example cards")).toBeUndefined();
		expect(text(host)).not.toContain("Example cards: words in hiragana");
		expect(host.querySelector(".deck-pick")?.textContent).toBe("All my cards65");

		const area = host.querySelector("textarea.text-paste") as HTMLTextAreaElement;
		await type(win, area, "#deck: Food\nすし::sushi\n::broken\nごはん::rice|meal");
		await click(button(host, "Add pasted cards"));
		expect(host.querySelector(".import-outcome")?.textContent).toBe("2 added, 0 already there");
		expect(host.querySelector(".import-issues")?.textContent).toBe(
			"Line 3: The question is empty.",
		);
		expect(host.querySelector(".deck-pick")?.textContent).toBe("All my cards67");
	});
});

test("Edition: the file format is explained, behind a plain label", async () => {
	await withCards(async (host) => {
		await mode(host, "Edition");
		await click(button(host, "Add many at once"));
		const help = host.querySelector(".card-format") as HTMLDetailsElement;
		expect(help.open).toBe(false);
		expect(help.querySelector("summary")?.textContent).toBe("Show me the file format");
		expect(help.textContent).toContain("separated by a bar");
		expect(help.textContent).toContain("#deck: Japanese::Food");
		expect(help.querySelector("pre")?.textContent).toContain("ごはん::rice|meal");
	});
});

test("Edition: Delete all cards asks first, then empties the library", async () => {
	await withCards(async (host) => {
		await mode(host, "Edition");
		await click(button(host, "Add many at once"));
		await click(button(host, "Try the example cards"));
		await click(button(host, "Done"));
		await click(button(host, "Delete all cards"));
		expect(text(host)).toContain("Delete all 65 cards?");
		await click(button(host, "Keep them"));
		expect(host.querySelector(".deck-pick")?.textContent).toBe("All my cards65");
		await click(button(host, "Delete all cards"));
		await click(button(host, "Delete them all"));
		expect(host.querySelector(".deck-pick")?.textContent).toBe("All my cards0");
		expect(text(host)).toContain("No cards here yet.");
	});
});

test("none of the technical words is used as a label on the main screens", async () => {
	const banned = /\b(front|back|deck|decks|tags|json|import)\b/i;
	const labels = (host: HTMLElement) =>
		[
			...host.querySelectorAll(
				"main label, main button, main h1, main h2, main h3, main summary, main legend, main option, main .eyebrow, header .header-section-label",
			),
		]
			// The file-format help is allowed to name the file keywords.
			.filter((el) => !el.closest(".card-format-body"))
			.map((el) => el.textContent ?? "");
	await withCards(async (host) => {
		await withExamples(host);
		for (const name of ["Presentation", "Revise", "Edition"]) {
			await mode(host, name);
			for (const label of labels(host))
				expect(label, `${name}: ${label}`).not.toMatch(banned);
		}
		// Also with the optional parts open.
		await act(async () => {
			for (const d of host.querySelectorAll("details")) (d as HTMLDetailsElement).open = true;
		});
		for (const label of labels(host)) expect(label, label).not.toMatch(banned);
	});
});

test("the Text page offers one way in, Revise cards, which is always on and opens the Cards page", async () => {
	await withCards(async (host) => {
		const main = host.querySelector("main") as HTMLElement;
		expect(main.firstElementChild?.classList.contains("start-actions")).toBe(true);
		expect(
			[...main.querySelectorAll(".start-action-title")].map((el) => el.textContent),
		).toEqual(["Revise cards"]);
		const action = main.querySelector(".start-action") as HTMLButtonElement;
		// No cards yet: still on, and it says so.
		expect(action.disabled).toBe(false);
		expect(text(action)).toContain("No cards yet");
		await click(action);
		// The Cards page opens on Presentation, with its friendly first step.
		expect(host.querySelector(".cards-empty")).toBeTruthy();
		expect(host.querySelector(".cards-modes")).toBeTruthy();
	}, "/text");
});

test("with cards, Revise cards on the Text page says how many and opens Presentation", async () => {
	await withCards(async (host) => {
		await withExamples(host);
	});
	await withCards(async (host) => {
		const action = host.querySelector(".start-action") as HTMLButtonElement;
		expect(text(action)).toContain("65 cards ready");
		await click(action);
		expect(host.querySelector(".present-front")?.textContent).toBe("ねこ");
		expect(host.querySelector(".review")).toBeNull();
	}, "/text");
});

/** The Text page's two tabs: opens "My texts" or "Add a text". */
const textTab = (host: HTMLElement, name: string) =>
	click(
		[...host.querySelectorAll<HTMLButtonElement>(".text-tabs button")].find((b) =>
			b.textContent?.includes(name),
		),
	);

test("on the Text page, a text you add can be typed from its row", async () => {
	await withCards(async (host, win) => {
		await textTab(host, "Add a text");
		await type(
			win,
			host.querySelector("textarea") as HTMLTextAreaElement,
			"こんにちは、世界。",
		);
		await click(button(host, "Add text"));
		await textTab(host, "My texts");
		await click(button(host, "Type this text"));
		expect(host.querySelector(".text-target")).toBeTruthy();
		expect(host.querySelector(".start-actions")).toBeNull();
	}, "/text");
});

test("the Text page lists your texts first, adds many at once behind a plain label, and avoids the technical words", async () => {
	await withCards(async (host, win) => {
		expect(host.querySelector("h1")?.textContent).toBe("Practice with your own texts.");
		expect(host.querySelector("header .header-section-label")?.textContent).toBe("My texts");
		// My texts comes first: the list is there and the form is on the other tab.
		expect(host.querySelector("section[aria-labelledby$='-library']")).not.toBeNull();
		expect(button(host, "Add many at once")).toBeUndefined();
		await textTab(host, "Add a text");
		const many = button(host, "Add many at once");
		expect(many).toBeTruthy();
		expect(host.querySelector("details.add-many")).toBeNull();
		expect(host.querySelector("[role=dialog]")).toBeNull();
		await click(many);
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		expect(dialog.querySelector("h2")?.textContent).toBe("Add many at once");
		expect(text(dialog)).toContain("Add text files");
		await click(button(dialog, "Done"));
		expect(host.querySelector("[role=dialog]")).toBeNull();
		await type(win, host.querySelector("textarea") as HTMLTextAreaElement, "犬が好きです。");
		await click(button(host, "Add text"));
		const banned = /\b(front|back|deck|decks|tags|json|import)\b/i;
		const labels = [
			...host.querySelectorAll(
				"main label, main button, main h1, main h2, main h3, main summary, main .eyebrow",
			),
		].map((el) => el.textContent ?? "");
		for (const label of labels) expect(label, label).not.toMatch(banned);
	}, "/text");
});

test("Presentation: Space flips the answers even when a button has focus, and does not press that button", async () => {
	await withCards(async (host, win) => {
		await withExamples(host);
		const next = button(host, "Next");
		next.focus();
		const fire = async (type: string) => {
			const event = new win.KeyboardEvent(type, {
				key: " ",
				bubbles: true,
				cancelable: true,
			}) as unknown as KeyboardEvent;
			await act(async () => {
				next.dispatchEvent(event);
			});
			return event;
		};
		const down = await fire("keydown");
		const up = await fire("keyup");
		// Both halves are taken, so the browser never turns them into a click on Next.
		expect(down.defaultPrevented).toBe(true);
		expect(up.defaultPrevented).toBe(true);
		expect(placed(host)).toBe("Card 1 of 65");
		expect(text(host.querySelector(".present-answer") as HTMLElement)).toContain(
			"Tap the card",
		);
		await fire("keydown");
		expect(host.querySelector(".present-answer")?.textContent).toBe("cat  ·  neko");
	});
});

test("Presentation: the < and > keys go to the first and last card, with or without Shift", async () => {
	await withCards(async (host, win) => {
		await withExamples(host);
		await press(win, host, ">");
		expect(placed(host)).toBe("Card 65 of 65");
		await press(win, host, "<");
		expect(placed(host)).toBe("Card 1 of 65");
		// The same two keys on a layout where Shift is not held: the key itself is the comma or period.
		await press(win, host, ".", "Period");
		expect(placed(host)).toBe("Card 65 of 65");
		await press(win, host, ",", "Comma");
		expect(placed(host)).toBe("Card 1 of 65");
		// Up and Down jump ten; PageUp, PageDown, Home and End do nothing any more.
		await press(win, host, "ArrowDown");
		expect(placed(host)).toBe("Card 11 of 65");
		for (const key of ["PageDown", "PageUp", "Home", "End"]) {
			await press(win, host, key);
			expect(placed(host), key).toBe("Card 11 of 65");
		}
	});
});

test("choosing a folder with the pointer hands the keys back to the page", async () => {
	await withCards(async (host, win) => {
		await withExamples(host);
		const select = host.querySelector(".folder-select select") as HTMLSelectElement;
		const setter = Object.getOwnPropertyDescriptor(
			(host.ownerDocument.defaultView as unknown as Window).HTMLSelectElement.prototype,
			"value",
		)?.set;
		select.focus();
		await act(async () => {
			select.dispatchEvent(
				new win.Event("pointerdown", { bubbles: true }) as unknown as Event,
			);
			setter?.call(select, "Examples::No answer");
			select.dispatchEvent(new win.Event("change", { bubbles: true }) as unknown as Event);
		});
		expect(host.ownerDocument.activeElement).not.toBe(select);
		// With the keyboard the list keeps focus, so its arrows keep working.
		select.focus();
		await act(async () => {
			select.dispatchEvent(
				new win.KeyboardEvent("keydown", {
					key: "ArrowDown",
					bubbles: true,
				}) as unknown as Event,
			);
			setter?.call(select, "");
			select.dispatchEvent(new win.Event("change", { bubbles: true }) as unknown as Event);
		});
		expect(host.ownerDocument.activeElement).toBe(select);
	});
});

test("the text size buttons show a minus and a plus beside the letter", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		expect(host.querySelector("[aria-label='Smaller text'] svg")).toBeTruthy();
		expect(host.querySelector("[aria-label='Larger text'] svg")).toBeTruthy();
	});
});

test("in Portuguese the examples come in Portuguese, in their own folders", async () => {
	await withCards(
		async (host) => {
			expect(host.querySelector(".cards-empty h2")?.textContent).toBe("Nenhum cartão ainda.");
			await click(button(host, "Experimentar os cartões de exemplo"));
			expect(host.querySelector(".cards-empty")).toBeNull();
			expect(host.querySelector(".present-front")?.textContent).toBe("ねこ");
			expect(text(host)).toContain("Exemplos");
			expect(text(host)).toContain("Palavras em hiragana");
			expect(text(host)).not.toContain("Hiragana words");
		},
		"/cards",
		"pt-BR",
	);
});

test("Edition: Ask an AI copies a prompt with the request first and the file format after it", async () => {
	const copied: string[] = [];
	await withCards(async (host, win) => {
		Object.defineProperty(win.navigator, "clipboard", {
			configurable: true,
			value: { writeText: async (value: string) => copied.push(value) },
		});
		await mode(host, "Edition");
		await click(button(host, "Add many at once"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		expect(text(dialog)).toContain("Ask an AI to make your cards");
		const ask = dialog.querySelector(".ask-ai textarea") as HTMLTextAreaElement;
		// The box only asks the question; the line under it says once, and stays, that KanaType builds
		// a ready-made prompt.
		expect(ask.placeholder).toContain("a poem, an article, an anime");
		expect(ask.placeholder).not.toContain("ready-made prompt");
		expect(ask.placeholder).not.toContain("copy that prompt below");
		const askText = text(dialog.querySelector(".ask-ai") as HTMLElement);
		expect(askText).toContain(
			"KanaType adds this to a ready-made prompt. Press Copy the prompt",
		);
		expect(askText.split("ready-made prompt")).toHaveLength(2);
		expect(button(dialog, "Copy the prompt").getAttribute("data-variant")).toBe("default");
		await type(win, ask, "Twenty words from the first chapter of Ghibli's Spirited Away");
		await click(button(dialog, "Copy the prompt"));
		expect(copied).toHaveLength(1);
		const prompt = copied[0];
		expect(prompt.startsWith("Twenty words from the first chapter")).toBe(true);
		for (const rule of [
			"One card per line: the question, then ::, then the answer.",
			"Several accepted answers are separated by a bar",
			"A line #deck: Japanese::Food",
			"Up to 5,000 cards",
		]) {
			expect(prompt).toContain(rule);
		}
		expect(prompt).toContain("```\n#deck: Japanese::Food");
		expect(prompt).toContain("Reply with only the cards");
		expect(text(host)).toContain("Prompt copied.");
	});
});

test("Edition: the two help sections are closed toggles with a triangle, and the AI one says how to bring the answer back", async () => {
	await withCards(async (host) => {
		await mode(host, "Edition");
		await click(button(host, "Add many at once"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		const toggles = [...dialog.querySelectorAll<HTMLDetailsElement>("details.disclosure")];
		expect(toggles.map((d) => d.querySelector("summary")?.textContent)).toEqual([
			"Ask an AI to make your cards",
			"Show me the file format",
		]);
		for (const toggle of toggles) {
			expect(toggle.open).toBe(false);
			expect(toggle.querySelector("summary svg.disclosure-chevron")).not.toBeNull();
		}
		const steps = toggles[0].querySelector(".disclosure-steps")?.textContent ?? "";
		expect(steps).toContain("paste them in the list box");
		expect(steps).toContain(".txt file");
		// The buttons carry an icon.
		for (const label of ["Add cards from a file", "Add pasted cards", "Copy the prompt"]) {
			expect(button(dialog, label)?.querySelector("svg")).not.toBeNull();
		}
	});
});

test("cards an assistant adds while the page is open appear at once, with no restart", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		await mode(host, "Revise");
		expect(host.querySelector("#cards-revise")?.textContent).toBe("65 cards ready");
		await act(async () => {
			await memoryCardLibraryForTests().addMany([
				{ deck: [], tags: [], front: "犬", answers: ["dog"] },
				{ deck: [], tags: [], front: "猫", answers: ["cat"] },
			]);
			// What the MCP bridge does once the assistant's change has gone through.
			notifyLibraryChanged();
		});
		expect(host.querySelector("#cards-revise")?.textContent).toBe("67 cards ready");
	});
});

test("every delete button on the Edition tab looks like danger: card, folder and all cards", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		await mode(host, "Edition");
		const danger = (element: Element | undefined) =>
			element?.className.includes("hover:bg-destructive") === true;
		const cardDelete = host.querySelector('.card-list .icon-action[title="Delete"]');
		const folderDelete = host.querySelector(".deck-line .icon-action");
		const deleteAll = exact(host, "Delete all cards");
		expect(cardDelete, "card").toBeTruthy();
		expect(folderDelete, "folder").toBeTruthy();
		expect(deleteAll, "all cards").toBeTruthy();
		expect(danger(cardDelete ?? undefined)).toBe(true);
		expect(danger(folderDelete ?? undefined)).toBe(true);
		expect(danger(deleteAll)).toBe(true);
		// The buttons that keep things stay neutral.
		expect(danger(exact(host, "Edit"))).toBe(false);
	});
});

test("the three modes and the Revise controls carry icons; the names are unchanged", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		const tabs = [...host.querySelectorAll(".cards-modes button")];
		expect(tabs.map((b) => b.textContent)).toEqual(["Revise", "Presentation", "Edition"]);
		for (const tab of tabs) expect(tab.querySelector("svg[aria-hidden=true]")).toBeTruthy();
		await mode(host, "Revise");
		expect(
			host.querySelector(".revise-row .folder-select-field svg[aria-hidden=true]"),
		).toBeTruthy();
		expect(button(host, "Start revising").querySelector("svg[aria-hidden=true]")).toBeTruthy();
		// Pressed state still reads from the control, not from the icon.
		expect(tabs[0].getAttribute("aria-pressed")).toBe("true");
	});
});

test("while revising, the page says so, so a phone held sideways can give the card the room", async () => {
	await withCards(async (host) => {
		await withExamples(host);
		await mode(host, "Revise");
		const main = host.querySelector("main.cards-main") as HTMLElement;
		expect(main.hasAttribute("data-reviewing")).toBe(false);
		await click(button(host, "Start revising"));
		expect(main.hasAttribute("data-reviewing")).toBe(true);
		await click(button(host, "Stop"));
		expect(main.hasAttribute("data-reviewing")).toBe(false);
	});
});

test("Edition: a search narrows the list, says how many, and delete all still means all", async () => {
	await withCards(async (host, win) => {
		await act(async () => {
			await memoryCardLibraryForTests().addMany([
				{ deck: ["Animals"], tags: ["pet"], front: "犬", answers: ["dog"] },
				{ deck: ["Animals"], tags: ["pet"], front: "猫", answers: ["cat"] },
				{ deck: ["Animals"], tags: [], front: "鳥", answers: ["bird"] },
				{ deck: ["Food"], tags: [], front: "米", answers: ["rice"] },
				{ deck: ["Food"], tags: [], front: "魚", answers: ["fish"] },
				{ deck: ["Food"], tags: [], front: "肉", answers: ["meat"] },
			]);
			notifyLibraryChanged();
		});
		await mode(host, "Edition");
		const box = () => host.querySelector<HTMLInputElement>(".card-search input");
		const rows = () =>
			[...host.querySelectorAll(".card-list h3")].map((row) => row.textContent);
		await type(win, box() as HTMLInputElement, "cat");
		expect(rows()).toEqual(["猫"]);
		expect(text(host)).toContain("1 of 6");
		expect(text(host)).toContain("Delete all");
		await type(win, box() as HTMLInputElement, "zzz");
		expect(text(host)).toContain("No cards match “zzz”.");
		await click(button(host, "Clear search"));
		expect(rows()).toHaveLength(6);
		// Inside a folder, matches elsewhere are offered rather than shown.
		await click(button(host, "Food"));
		await type(win, box() as HTMLInputElement, "dog");
		expect(text(host)).toContain("1 match in other folders.");
		await click(button(host, "Search all my cards"));
		expect(rows()).toEqual(["犬"]);
	});
});
