import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import App from "@/App";
import { resetMemoryCardLibraryForTests } from "@/hooks/useCardServices";
import { resetMemoryLibraryForTests } from "@/hooks/useTextServices";
import { LanguageProvider } from "@/i18n/LanguageProvider";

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
				<LanguageProvider initialLanguage="en">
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
const click = (el: Element | undefined | null) => act(async () => (el as HTMLElement).click());
const mode = (host: HTMLElement, name: string) =>
	click([...host.querySelectorAll(".cards-modes button")].find((b) => b.textContent === name));
const press = (win: Window, target: Element, key: string) =>
	act(async () => {
		target.dispatchEvent(
			new win.KeyboardEvent("keydown", {
				key,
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
		expect(host.querySelector("#cards-add")?.textContent).toBe("Add a card");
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

test("Presentation is read-only: one card, tap to show the answer, arrows and buttons to move", async () => {
	await withCards(async (host, win) => {
		await withExamples(host);
		// Nothing here changes a card.
		for (const label of [
			"Edit",
			"Delete",
			"Add card",
			"Add cards from a file",
			"Add many at once",
		]) {
			expect(exact(host, label), label).toBeUndefined();
		}
		expect(host.querySelector("textarea, input[type=file], form")).toBeNull();

		expect(text(host)).toContain("Card 1 of 65");
		expect(host.querySelector(".present-front")?.textContent).toBe("ねこ");
		expect(text(host.querySelector(".present-answer") as HTMLElement)).toBe(
			"Tap the card to show the answer",
		);
		await click(host.querySelector(".present-card"));
		expect(host.querySelector(".present-answer")?.textContent).toBe("cat  ·  neko");
		await click(host.querySelector(".present-card"));
		expect(text(host.querySelector(".present-answer") as HTMLElement)).toContain(
			"Tap the card",
		);

		await press(win, host, "ArrowRight");
		expect(text(host)).toContain("Card 2 of 65");
		expect(host.querySelector(".present-front")?.textContent).toBe("いぬ");
		await press(win, host, "ArrowLeft");
		expect(host.querySelector(".present-front")?.textContent).toBe("ねこ");
		// Moving hides the answer again, and the ends wrap round.
		await click(host.querySelector(".present-card"));
		await click(button(host, "Previous"));
		expect(text(host)).toContain("Card 65 of 65");
		expect(text(host.querySelector(".present-answer") as HTMLElement)).toContain(
			"Tap the card",
		);
		await click(button(host, "Next"));
		expect(text(host)).toContain("Card 1 of 65");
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
		expect(text(host)).toContain("Card 1 of 5");
		await click(host.querySelector(".present-card"));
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
		expect(host.querySelector("#cards-add")).toBeTruthy();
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

test("Edition: the add form comes first, and adding many at once is collapsed", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		expect(host.querySelector("#cards-add")?.textContent).toBe("Add a card");
		const many = host.querySelector("details.add-many") as HTMLDetailsElement;
		expect(many.open).toBe(false);
		expect(many.querySelector("summary")?.textContent).toBe("Add many at once");
		// The form is above the collapsed block.
		const order = [host.querySelector("#cards-add"), many].map((el) =>
			[...host.querySelectorAll("*")].indexOf(el as Element),
		);
		expect(order[0]).toBeLessThan(order[1]);
		// Folder and labels are tucked under "More options".
		const more = host.querySelector("details.form-more") as HTMLDetailsElement;
		expect(more.open).toBe(false);

		await type(win, field(host, "Question"), "犬");
		await type(win, field(host, "Answer"), "dog | hound");
		await type(win, field(host, "Folder"), "Japanese::Animals");
		await type(win, field(host, "Labels"), "N5");
		await click(button(host, "Add card"));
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
		await type(win, field(host, "Question"), "猫");
		await click(button(host, "Add card"));
		expect(host.querySelector(".card-list")?.textContent).toContain("No answer needed");
		await type(win, field(host, "Question"), "猫");
		await click(button(host, "Add card"));
		expect(host.querySelectorAll(".card-list .text-row")).toHaveLength(1);
		expect(text(host)).toContain("You already have that card.");
	});
});

test("Edition: editing changes the card, and deleting asks first", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await type(win, field(host, "Question"), "犬");
		await type(win, field(host, "Answer"), "dog");
		await click(button(host, "Add card"));
		await click(host.querySelector(".card-list [aria-label^='Edit']"));
		expect(text(host)).toContain("Edit the card");
		await type(win, field(host, "Answer"), "dog | puppy");
		await click(button(host, "Save changes"));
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

test("Edition: an empty question cannot be added", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await type(win, field(host, "Question"), " ");
		expect(button(host, "Add card").disabled).toBe(true);
	});
});

test("Edition: row actions name the card they act on, so they stay clear as icons", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await type(win, field(host, "Question"), "犬");
		await click(button(host, "Add card"));
		const row = host.querySelector(".card-list .text-row") as HTMLElement;
		const labels = [...row.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
		expect(labels).toEqual(["Edit the card 犬", "Delete the card 犬"]);
		expect(row.querySelectorAll(".icon-action svg")).toHaveLength(2);
	});
});

test("Edition: many at once, from the examples or a pasted list, with the lines that could not be read", async () => {
	await withCards(async (host, win) => {
		await mode(host, "Edition");
		await click(button(host, "Try the example cards"));
		expect([...host.querySelectorAll(".deck-pick")].map((el) => el.textContent)).toEqual([
			"All my cards65",
			"Examples65",
			"Hiragana words20",
			"Kanji words20",
			"Katakana words20",
			"No answer5",
		]);
		await click(button(host, "Try the example cards"));
		expect(text(host)).toContain("You already have the example cards.");
		expect(host.querySelector(".deck-pick")?.textContent).toBe("All my cards65");

		const area = host.querySelector("textarea") as HTMLTextAreaElement;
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
		await click(button(host, "Try the example cards"));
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

test("on the Text page, a text you add can be typed from its row", async () => {
	await withCards(async (host, win) => {
		await type(
			win,
			host.querySelector("textarea") as HTMLTextAreaElement,
			"こんにちは、世界。",
		);
		await click(button(host, "Add text"));
		await click(button(host, "Type this text"));
		expect(host.querySelector(".text-target")).toBeTruthy();
		expect(host.querySelector(".start-actions")).toBeNull();
	}, "/text");
});

test("the Text page lists your texts first, adds many at once behind a plain label, and avoids the technical words", async () => {
	await withCards(async (host, win) => {
		expect(host.querySelector("h1")?.textContent).toBe("Practice with your own texts.");
		expect(host.querySelector("header .header-section-label")?.textContent).toBe("My texts");
		const order = ["section[aria-labelledby$='-library']", "details.add-many"].map((sel) =>
			[...host.querySelectorAll("*")].indexOf(host.querySelector(sel) as Element),
		);
		expect(order[0]).toBeGreaterThan(-1);
		expect(order[0]).toBeLessThan(order[1]);
		const many = host.querySelector("details.add-many") as HTMLDetailsElement;
		expect(many.open).toBe(false);
		expect(many.querySelector("summary")?.textContent).toBe("Add many at once");
		expect(text(many)).toContain("Add text files");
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
