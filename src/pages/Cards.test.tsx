import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import App from "@/App";
import { resetMemoryCardLibraryForTests } from "@/hooks/useCardServices";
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

afterEach(() => resetMemoryCardLibraryForTests());

async function withCards(check: (host: HTMLElement, win: Window) => Promise<void>) {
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
					<MemoryRouter initialEntries={["/cards"]}>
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
async function type(window: Window, input: HTMLInputElement, value: string) {
	const setter = Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set;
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
	[...host.querySelectorAll("button")].find(
		(b) => b.textContent?.trim() === text,
	) as HTMLButtonElement;

test("a card typed in appears in its deck, and the deck list counts it", async () => {
	await withCards(async (host, win) => {
		expect(host.textContent).toContain("No cards here yet.");
		await type(win, field(host, "Front"), "犬");
		await type(win, field(host, "Back"), "dog | hound");
		await type(win, field(host, "Deck"), "Japanese::Animals");
		await type(win, field(host, "Tags"), "N5");
		await act(async () => button(host, "Add card").click());
		const rows = [...host.querySelectorAll(".card-list .text-row")];
		expect(rows).toHaveLength(1);
		expect(rows[0].textContent).toContain("犬");
		expect(rows[0].textContent).toContain("dog | hound");
		expect(rows[0].textContent).toContain("Japanese › Animals");
		expect(rows[0].textContent).toContain("#n5");
		const decks = [...host.querySelectorAll(".deck-pick")].map((el) => el.textContent);
		expect(decks).toEqual(["All cards1", "Japanese1", "Animals1"]);
	});
});

test("a card with no back is a front-only card, and the same card is not added twice", async () => {
	await withCards(async (host, win) => {
		await type(win, field(host, "Front"), "猫");
		await act(async () => button(host, "Add card").click());
		expect(host.querySelector(".card-list")?.textContent).toContain("Front only");
		await type(win, field(host, "Front"), "猫");
		await act(async () => button(host, "Add card").click());
		expect(host.querySelectorAll(".card-list .text-row")).toHaveLength(1);
		expect(host.textContent).toContain("You already have that card.");
	});
});

test("editing changes the card, and deleting asks first", async () => {
	await withCards(async (host, win) => {
		await type(win, field(host, "Front"), "犬");
		await type(win, field(host, "Back"), "dog");
		await act(async () => button(host, "Add card").click());
		await act(async () => button(host, "Edit").click());
		expect(host.textContent).toContain("Edit the card");
		await type(win, field(host, "Back"), "dog | puppy");
		await act(async () => button(host, "Save changes").click());
		expect(host.querySelector(".card-list")?.textContent).toContain("dog | puppy");
		await act(async () => button(host, "Delete").click());
		expect(host.textContent).toContain("Delete this card?");
		await act(async () => button(host, "Keep it").click());
		expect(host.querySelectorAll(".card-list .text-row")).toHaveLength(1);
		await act(async () => button(host, "Delete").click());
		await act(async () => button(host, "Delete it").click());
		expect(host.querySelectorAll(".card-list .text-row")).toHaveLength(0);
	});
});

test("row actions name the card they act on, so they stay clear when shown as icons", async () => {
	await withCards(async (host, win) => {
		await type(win, field(host, "Front"), "犬");
		await act(async () => button(host, "Add card").click());
		const row = host.querySelector(".card-list .text-row") as HTMLElement;
		const labels = [...row.querySelectorAll("button")].map((b) => b.getAttribute("aria-label"));
		expect(labels).toEqual(["Edit the card 犬", "Delete the card 犬"]);
		expect(row.querySelectorAll(".icon-action svg")).toHaveLength(2);
		const deck = host.querySelector(".deck-line .icon-action");
		expect(deck).toBeNull(); // no deck yet: the card has none
	});
});

test("an empty front is refused with a reason", async () => {
	await withCards(async (host, win) => {
		await type(win, field(host, "Front"), " ");
		expect(button(host, "Add card").disabled).toBe(true);
	});
});

test("the example cards are offered first, added once, and open as decks", async () => {
	await withCards(async (host) => {
		expect(host.textContent).toContain("Add 65 example cards");
		await act(async () => button(host, "Add the example cards").click());
		const decks = [...host.querySelectorAll(".deck-pick")].map((el) => el.textContent);
		expect(decks).toEqual([
			"All cards65",
			"Examples65",
			"Front only5",
			"Hiragana words20",
			"Kanji words20",
			"Katakana words20",
		]);
		await act(async () => button(host, "Add the example cards").click());
		expect(host.textContent).toContain("You already have the example cards.");
		expect(host.querySelector(".deck-pick")?.textContent).toBe("All cards65");
	});
});

test("pasted cards are added and the lines that could not be read are listed", async () => {
	await withCards(async (host, win) => {
		const area = host.querySelector<HTMLTextAreaElement>("textarea") as HTMLTextAreaElement;
		const setter = Object.getOwnPropertyDescriptor(
			win.HTMLTextAreaElement.prototype,
			"value",
		)?.set;
		await act(async () => {
			setter?.call(area, "#deck: Food\nすし::sushi\n::broken\nごはん::rice|meal");
			area.dispatchEvent(new win.Event("input", { bubbles: true }) as unknown as Event);
		});
		await act(async () => button(host, "Add pasted cards").click());
		expect(host.querySelector(".import-outcome")?.textContent).toBe("2 added, 0 already there");
		expect(host.querySelector(".import-issues")?.textContent).toBe(
			"Line 3: The front is empty.",
		);
		expect(host.querySelectorAll(".card-list .text-row")).toHaveLength(2);
		expect(host.querySelector(".card-list")?.textContent).toContain("rice | meal");
	});
});

test("the page explains how to write a card file", async () => {
	await withCards(async (host) => {
		const help = host.querySelector(".card-format");
		expect(help?.textContent).toContain("separated by a bar");
		expect(help?.textContent).toContain("#deck: Japanese::Food");
		expect(help?.querySelector("pre")?.textContent).toContain("ごはん::rice|meal");
	});
});

test("Delete all cards asks first, then empties the library", async () => {
	await withCards(async (host) => {
		await act(async () => button(host, "Add the example cards").click());
		await act(async () => button(host, "Delete all cards").click());
		expect(host.textContent).toContain("Delete all 65 cards?");
		await act(async () => button(host, "Keep them").click());
		expect(host.querySelector(".deck-pick")?.textContent).toBe("All cards65");
		await act(async () => button(host, "Delete all cards").click());
		await act(async () => button(host, "Delete them all").click());
		expect(host.querySelector(".deck-pick")?.textContent).toBe("All cards0");
		expect(host.textContent).toContain("No cards here yet.");
		expect(host.textContent).toContain("Add 65 example cards");
	});
});
