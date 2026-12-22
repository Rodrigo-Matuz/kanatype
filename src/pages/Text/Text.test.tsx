import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import {
	memoryTextLibraryForTests,
	resetMemoryLibraryForTests,
} from "@/hooks/storage/useTextServices";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { notifyLibraryChanged } from "@/lib/storage/changes";
import { openLearningStore, resetDatabaseForTests } from "@/lib/storage/database";
import { openTestDriver } from "@/lib/storage/testDriver";
import TextPage from "./Text";

const names = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"HTMLInputElement",
	"HTMLTextAreaElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
	"isTauri",
] as const;
afterEach(() => {
	resetDatabaseForTests();
	resetMemoryLibraryForTests();
});

async function render(options: {
	tauri: boolean;
	prefs?: Record<string, string>;
	language?: "en" | "pt-BR";
}) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = names.map((key) => [key, scope[key]] as const);
	const window = new Window({
		url: "http://localhost/#/text",
		settings: { navigator: { userAgent: "Mozilla/5.0 (Linux; Android 14) KanaTypeTest" } },
	});
	Object.assign(globalThis, {
		window,
		document: window.document,
		navigator: window.navigator,
		localStorage: window.localStorage,
		HTMLElement: window.HTMLElement,
		HTMLInputElement: window.HTMLInputElement,
		HTMLTextAreaElement: window.HTMLTextAreaElement,
		Node: window.Node,
		Event: window.Event,
		IS_REACT_ACT_ENVIRONMENT: true,
	});
	if (options.tauri) (globalThis as Record<string, unknown>).isTauri = true;
	for (const [key, value] of Object.entries(options.prefs ?? {}))
		window.localStorage.setItem(key, value);
	const db = openTestDriver();
	const store = options.tauri ? await openLearningStore(async () => db) : null;
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => {
		root.render(
			<LanguageProvider initialLanguage={options.language ?? "en"}>
				<MemoryRouter>
					<TextPage />
				</MemoryRouter>
			</LanguageProvider>,
		);
	});
	await settle();
	const done = async () => {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	};
	return { host, window, store, done };
}

const evt = (window: Window, type: string) =>
	new window.Event(type, { bubbles: true }) as unknown as Event;

const settle = () =>
	act(async () => {
		await new Promise((resolve) => setTimeout(resolve, 20));
	});

const button = (host: HTMLElement, label: string) =>
	[...host.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
		b.textContent?.includes(label),
	);

/** Sets a textarea's value the way typing does, so React's onChange sees it. */
function setValue(window: Window, field: HTMLTextAreaElement | HTMLInputElement, value: string) {
	const proto =
		field instanceof window.HTMLTextAreaElement
			? window.HTMLTextAreaElement
			: window.HTMLInputElement;
	const setter = Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set;
	setter?.call(field, value);
}

async function type(window: Window, field: HTMLTextAreaElement | HTMLInputElement, value: string) {
	await act(async () => {
		setValue(window, field, value);
		field.dispatchEvent(evt(window, "input"));
	});
}

/** Opens one of the page's two tabs ("My texts" or "Add a text"). */
async function openTab(host: HTMLElement, name: string) {
	const tab = [...host.querySelectorAll<HTMLButtonElement>(".text-tabs button")].find((b) =>
		b.textContent?.includes(name),
	);
	if (!tab) throw new Error(`no tab ${name}`);
	await act(async () => tab.click());
	await settle();
}

/** Adds a text through the form on the "Add a text" tab, and comes back to "My texts". */
async function addText(host: HTMLElement, window: Window, content: string, title = "") {
	await openTab(host, "Add a text");
	const paste = host.querySelector<HTMLTextAreaElement>("textarea.text-paste");
	if (!paste) throw new Error("no paste box");
	await act(async () => {
		setValue(window, paste, content);
		paste.dispatchEvent(evt(window, "input"));
	});
	if (title) {
		const titleField = host.querySelector<HTMLInputElement>("input.text-input");
		if (!titleField) throw new Error("no title field");
		await act(async () => {
			setValue(window, titleField, title);
			titleField.dispatchEvent(evt(window, "input"));
		});
	}
	await act(async () => button(host, "Add text")?.click());
	await settle();
	await openTab(host, "My texts");
}

test("the browser keeps pasted texts only for the page, says so, and lists them", async () => {
	const { host, window, done } = await render({ tauri: false });
	expect(host.textContent).toContain("stay only while this page is open");
	expect(host.textContent).toContain("No texts yet");
	await addText(host, window, "こんにちは、世界。\nこれはテストです。", "Greeting");
	expect(host.textContent).toContain("Greeting");
	expect(host.textContent).toContain("1 of 500 texts");
	// Adding the same text again is refused as a duplicate, not stored twice.
	await addText(host, window, "こんにちは、世界。\nこれはテストです。");
	expect(host.textContent).toContain("Already in your texts");
	expect(host.textContent).toContain("1 of 500 texts");
	await done();
});

test("typing a passage to the end shows its result; Backspace corrections are counted", async () => {
	const { host, window, done } = await render({ tauri: false });
	await addText(host, window, "ねこ いぬ", "Animals");
	await act(async () => button(host, "Type this text")?.click());
	await settle();
	const field = host.querySelector<HTMLTextAreaElement>("textarea.text-field");
	if (!field) throw new Error("no typing field");
	expect(host.querySelectorAll(".text-cell").length).toBe(5);
	// Nothing but the passage, the field and the controls: no stray text between them.
	const strays = [...(host.querySelector(".text-run")?.childNodes ?? [])].filter(
		(node) => node.nodeType === 3 && node.textContent?.trim(),
	);
	expect(strays.length).toBe(0);
	await type(window, field, "ね");
	await type(window, field, "ねあ"); // wrong
	await type(window, field, "ね"); // fixed with Backspace
	await type(window, field, "ねこ いぬ");
	expect(host.textContent).toContain("Well done.");
	expect(host.textContent).toContain("History is off");
	const stat = (label: string) =>
		[...host.querySelectorAll(".text-stats div")]
			.find((d) => d.querySelector("dt")?.textContent === label)
			?.querySelector("dd")?.textContent;
	expect(stat("Wrong")).toBe("0");
	expect(stat("Fixed after a mistake")).toBe("1");
	expect(stat("Removed with Backspace")).toBe("1");
	await done();
});

test("input-method text is read only when composition ends", async () => {
	const { host, window, done } = await render({ tauri: false });
	await addText(host, window, "日本語", "Kanji");
	await act(async () => button(host, "Type this text")?.click());
	await settle();
	const field = host.querySelector<HTMLTextAreaElement>("textarea.text-field");
	if (!field) throw new Error("no typing field");
	await act(async () => field.dispatchEvent(evt(window, "compositionstart")));
	// The input method shows raw kana while converting: none of it counts yet.
	await type(window, field, "に");
	await type(window, field, "にほ");
	await type(window, field, "にほんご");
	expect(host.textContent).toContain("0 of 3 characters");
	await act(async () => {
		setValue(window, field, "日本語");
		field.dispatchEvent(evt(window, "input"));
		field.dispatchEvent(evt(window, "compositionend"));
	});
	expect(host.textContent).toContain("Well done.");
	await done();
});

test("with history on, a finished run is saved without the text and listed next time", async () => {
	const { host, window, store, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
	});
	await addText(host, window, "あい", "Two");
	await act(async () => button(host, "Type this text")?.click());
	await settle();
	const field = host.querySelector<HTMLTextAreaElement>("textarea.text-field");
	if (!field) throw new Error("no typing field");
	await type(window, field, "あい");
	await settle();
	expect(host.textContent).toContain("Saved to your history");
	const runs = await store?.challenges.list();
	expect(runs?.length).toBe(1);
	expect(JSON.stringify(runs)).not.toContain("あい");
	await done();
});

test("the library shows each text's earlier runs, on demand, and a deleted text's runs go with it", async () => {
	const { host, window, done } = await render({
		tauri: true,
		prefs: { "kanatype-record-history": "on" },
	});
	await addText(host, window, "あい", "Two");
	await addText(host, window, "うえ", "Never practised");
	const practise = async (title: string, typed: string) => {
		const row = [...host.querySelectorAll(".text-row")].find((r) =>
			r.textContent?.includes(title),
		);
		await act(async () => row?.querySelector<HTMLButtonElement>("button")?.click());
		await settle();
		const field = host.querySelector<HTMLTextAreaElement>("textarea.text-field");
		if (!field) throw new Error("no typing field");
		await type(window, field, typed);
		await settle();
		await act(async () => button(host, "Back to my texts")?.click());
		await settle();
	};
	await practise("Two", "あい");
	await practise("Two", "あい");
	const rowOf = (title: string) =>
		[...host.querySelectorAll(".text-row")].find((r) => r.textContent?.includes(title));
	const summary = rowOf("Two")?.querySelector("summary");
	expect(summary?.textContent).toBe("Earlier runs (2)");
	// A text never practised has no runs entry.
	expect(rowOf("Never practised")?.querySelector("summary")).toBeNull();
	// Closed: nothing read yet. Open: the two runs, newest first.
	expect(rowOf("Two")?.querySelectorAll(".text-history li").length).toBe(0);
	const details = rowOf("Two")?.querySelector("details");
	await act(async () => {
		if (details) details.open = true;
		details?.dispatchEvent(new window.Event("toggle") as unknown as Event);
	});
	await settle();
	expect(rowOf("Two")?.querySelectorAll(".text-history li").length).toBe(2);
	// Deleting the text takes its runs out of the list.
	await act(async () => {
		[...(rowOf("Two")?.querySelectorAll("button") ?? [])]
			.find((b) => b.textContent === "Delete")
			?.click();
	});
	await act(async () => button(host, "Delete it")?.click());
	await settle();
	expect(rowOf("Two")).toBeUndefined();
	expect(host.querySelectorAll(".text-row summary").length).toBe(0);
	await done();
});

test("with no texts the page offers three examples; adding them is one click, and once", async () => {
	const { host, done } = await render({ tauri: false });
	expect(host.textContent).toContain("Nothing to type yet?");
	await act(async () => button(host, "Try the example texts")?.click());
	await settle();
	expect(host.textContent).toContain("Example: hiragana only");
	expect(host.textContent).toContain("Example: katakana only");
	expect(host.textContent).toContain("Example: mixed with kanji");
	expect(host.textContent).toContain("3 of 500 texts");
	// The offer goes once there are texts, and it is not offered again in the add-many window either.
	expect(host.textContent).not.toContain("Nothing to type yet?");
	await openTab(host, "Add a text");
	await act(async () => button(host, "Add many at once")?.click());
	await settle();
	expect(button(host, "Try the example texts")).toBeUndefined();
	expect(host.textContent).not.toContain("Nothing to type yet?");
	expect(button(host, "Add text files")).toBeDefined();
	await done();
});

test("in Portuguese the example texts have Portuguese names", async () => {
	const { host, done } = await render({ tauri: false, language: "pt-BR" });
	expect(host.textContent).toContain("Nada para digitar ainda?");
	await act(async () => button(host, "Experimentar os textos de exemplo")?.click());
	await settle();
	expect(host.textContent).toContain("Exemplo: só hiragana");
	expect(host.textContent).toContain("Exemplo: só katakana");
	expect(host.textContent).toContain("Exemplo: misto, com kanji");
	await done();
});

test("a search box appears with a longer list and finds texts by title or by words inside them", async () => {
	const { host, window, done } = await render({ tauri: false });
	const search = () => host.querySelector<HTMLInputElement>('input[type="search"]');
	const rows = () => host.querySelectorAll(".text-row").length;
	for (let n = 1; n <= 5; n++) await addText(host, window, `こんにちは ${n}`, `Poema ${n}`);
	expect(search()).toBeNull();
	await addText(host, window, "古池や 蛙飛び込む 水の音", "Haiku");
	expect(search()).not.toBeNull();
	expect(rows()).toBe(6);
	const find = async (value: string) => {
		const field = search();
		if (!field) throw new Error("no search box");
		await act(async () => {
			setValue(window, field, value);
			field.dispatchEvent(evt(window, "input"));
		});
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 300));
		});
	};
	await find("poema");
	expect(rows()).toBe(5);
	expect(host.textContent).toContain("5 texts found of 6");
	await find("蛙");
	expect(rows()).toBe(1);
	expect(host.textContent).toContain("1 text found of 6");
	await find("nothing like this");
	expect(rows()).toBe(0);
	expect(host.textContent).toContain("No text has “nothing like this”.");
	await find("");
	expect(rows()).toBe(6);
	await done();
});

test("Add many at once: the examples and the files button sit in one row with icons, and the examples go once added", async () => {
	const { host, done } = await render({ tauri: false });
	await openTab(host, "Add a text");
	await act(async () => button(host, "Add many at once")?.click());
	await settle();
	const dialog = host.querySelector("[role=dialog]") as HTMLElement;
	const row = dialog.querySelector(".text-actions") as HTMLElement;
	const labels = [...row.querySelectorAll("button")].map((b) => b.textContent?.trim());
	expect(labels).toEqual(["Try the example texts", "Add text files"]);
	for (const b of row.querySelectorAll("button")) expect(b.querySelector("svg")).not.toBeNull();
	await act(async () => button(dialog as HTMLElement, "Try the example texts")?.click());
	await settle();
	expect(
		[...(dialog.querySelectorAll(".text-actions button") ?? [])].map((b) =>
			b.textContent?.trim(),
		),
	).toEqual(["Add text files"]);
	await done();
});

test("Ask an AI for a text: a closed toggle, with the way back, a size, and a prompt that carries both", async () => {
	const copied: string[] = [];
	const { host, window, done } = await render({ tauri: false });
	await openTab(host, "Add a text");
	Object.defineProperty(window.navigator, "clipboard", {
		configurable: true,
		value: { writeText: async (value: string) => copied.push(value) },
	});
	const toggle = host.querySelector<HTMLDetailsElement>("details.ask-ai");
	expect(toggle?.querySelector("summary")?.textContent).toBe("Ask an AI for a text");
	expect(toggle?.open).toBe(false);
	expect(toggle?.querySelector("summary svg.disclosure-chevron")).not.toBeNull();
	const steps = toggle?.querySelector(".disclosure-steps")?.textContent ?? "";
	expect(steps).toContain("press Add text");
	expect(steps).toContain(".txt file");
	const area = toggle?.querySelector("textarea") as HTMLTextAreaElement;
	expect(area.placeholder).toContain("a poem, an article, an anime");
	expect(area.placeholder).not.toContain("ready-made prompt");
	expect(area.placeholder).not.toContain("copy that prompt below");
	expect(toggle?.textContent).toContain(
		"KanaType adds this to a ready-made prompt. Press Copy the prompt",
	);
	// Said once: the line under the box, not the placeholder inside it.
	expect((toggle?.textContent ?? "").split("ready-made prompt")).toHaveLength(2);
	await type(window, area, "A short story about a cat at a station");
	const box = toggle?.querySelector(".length-number") as HTMLInputElement;
	const slider = toggle?.querySelector("input[type=range]") as HTMLInputElement;
	expect(box.value).toBe("300");
	expect(toggle?.textContent).toContain("About 300 Japanese characters.");
	await type(window, box, "800");
	expect(toggle?.textContent).toContain("About 800 Japanese characters.");
	expect(slider.getAttribute("aria-valuetext")).toBe("800 characters");
	await act(async () => button(host, "Copy the prompt")?.click());
	await settle();
	expect(copied).toHaveLength(1);
	expect(copied[0].startsWith("A short story about a cat at a station\n\n")).toBe(true);
	expect(copied[0]).toContain("about 800 Japanese characters");
	expect(copied[0]).toContain("No romaji");
	expect(copied[0]).toContain("Reply with only the text");
	expect(host.textContent).toContain("Prompt copied.");
	await done();
});

test("a text an assistant adds or deletes while the page is open shows up at once", async () => {
	const { host, done } = await render({ tauri: false });
	expect(host.textContent).toContain("No texts yet");
	const library = memoryTextLibraryForTests();
	await act(async () => {
		await library.add({
			title: "From my assistant",
			content: "ひとつめのぶんです。",
			source: "mcp",
		});
		notifyLibraryChanged();
	});
	expect(host.textContent).toContain("From my assistant");
	expect(host.textContent).toContain("1 of 500 texts");
	await act(async () => {
		const [only] = await library.list();
		await library.remove(only.id);
		notifyLibraryChanged();
	});
	expect(host.textContent).not.toContain("From my assistant");
	expect(host.textContent).toContain("No texts yet");
	await done();
});

test("Delete in the text library looks like danger, and Rename does not", async () => {
	const { host, window, done } = await render({ tauri: false });
	await addText(host, window, "ねこがいます。", "Cat");
	const named = (label: string) =>
		[...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
	expect(named("Delete")?.className).toContain("hover:bg-destructive");
	expect(named("Rename")?.className ?? "").not.toContain("hover:bg-destructive");
	await done();
});

test("the library's buttons carry icons, the random and back buttons are full size, and search has a magnifier", async () => {
	const { host, window, done } = await render({ tauri: false });
	for (let n = 1; n <= 6; n++) await addText(host, window, `ねこがいます。${n}`, `Text ${n}`);
	const named = (label: string) =>
		[...host.querySelectorAll("button")].find((b) => b.textContent?.trim() === label);
	for (const label of ["Type this text", "Rename", "Delete", "Type a random text"]) {
		const found = named(label);
		expect(found?.querySelector("svg[aria-hidden=true]"), label).toBeTruthy();
	}
	// Same size as the other buttons, not the small outline one in the corner.
	expect(named("Type a random text")?.getAttribute("data-size")).toBe("default");
	expect(host.querySelector(".text-search-field svg[aria-hidden=true]")).toBeTruthy();
	expect(host.querySelector(".text-search-field input[type=search]")).toBeTruthy();
	await act(async () => named("Type this text")?.click());
	await settle();
	const back = named("Back to my texts");
	expect(back?.querySelector("svg[aria-hidden=true]")).toBeTruthy();
	expect(back?.getAttribute("data-size")).toBe("default");
	expect(named("Start over")?.getAttribute("data-size")).toBe("default");
	await done();
});

test("the length bar: the box and the bar agree, the Page keys and arrow buttons step evenly, and the warning grows", async () => {
	const { host, window, done } = await render({ tauri: false });
	await openTab(host, "Add a text");
	const toggle = host.querySelector<HTMLDetailsElement>("details.ask-ai") as HTMLDetailsElement;
	const box = toggle.querySelector(".length-number") as HTMLInputElement;
	const slider = toggle.querySelector("input[type=range]") as HTMLInputElement;
	const note = () => toggle.querySelector(".length-warning")?.getAttribute("data-warning");
	expect(note()).toBe("none");
	// An exact value moves the bar to its nearest stop; a half-typed or out-of-range one changes nothing.
	await type(window, box, "1500");
	expect(note()).toBe("short");
	expect(toggle.textContent).toContain("An AI may come out shorter than asked");
	await type(window, box, "20");
	expect(note()).toBe("short");
	await type(window, box, "7000");
	expect(note()).toBe("several");
	expect(toggle.textContent).toContain("several shorter texts");
	// The bar's ends are the limits.
	const key = (name: string) =>
		act(async () => {
			slider.dispatchEvent(
				Object.assign(new window.Event("keydown", { bubbles: true, cancelable: true }), {
					key: name,
				}) as unknown as Event,
			);
		});
	// The length is 7,000: the Page keys move it by the same 500 whatever the bar's stops are.
	const length = () => slider.getAttribute("aria-valuetext") ?? "";
	await key("PageDown");
	expect(length()).toContain("6,500");
	await key("PageUp");
	await key("PageUp");
	expect(length()).toContain("7,500");
	// The buttons either side do the same steps, and stop at the limits.
	const shorter = host.querySelector<HTMLButtonElement>(
		'[aria-label="Much shorter"]',
	) as HTMLButtonElement;
	const longer = host.querySelector<HTMLButtonElement>(
		'[aria-label="Much longer"]',
	) as HTMLButtonElement;
	await act(async () => shorter.click());
	expect(length()).toContain("7,000");
	await type(window, box, "50");
	expect(shorter.disabled).toBe(true);
	await act(async () => longer.click());
	expect(length()).toContain("100 ");
	await type(window, box, "10000");
	expect(longer.disabled).toBe(true);
	await done();
});

test("two tabs, My texts first: the list on one, the form on the other, and the toast follows you", async () => {
	const { host, window, done } = await render({ tauri: false });
	const tabs = () =>
		[...host.querySelectorAll<HTMLButtonElement>(".text-tabs button")].map((b) => [
			b.textContent?.trim(),
			b.getAttribute("aria-checked") ?? b.getAttribute("aria-pressed"),
		]);
	expect(tabs().map(([name]) => name)).toEqual(["My texts", "Add a text"]);
	for (const b of host.querySelectorAll(".text-tabs button"))
		expect(b.querySelector("svg[aria-hidden='true']")).not.toBeNull();
	// My texts is open: the list is there, the form is not.
	expect(host.querySelector("textarea.text-paste")).toBeNull();
	expect(host.textContent).toContain("0 of 500 texts");
	await openTab(host, "Add a text");
	expect(host.querySelector("textarea.text-paste")).not.toBeNull();
	expect(host.textContent).not.toContain("No texts yet");
	// Adding keeps you on the form (to add another), and the toast says it worked.
	const paste = host.querySelector<HTMLTextAreaElement>(
		"textarea.text-paste",
	) as HTMLTextAreaElement;
	await type(window, paste, "ねこがいます。");
	await act(async () => button(host, "Add text")?.click());
	await settle();
	expect(host.querySelector("textarea.text-paste")).not.toBeNull();
	expect(host.textContent).toContain("Added");
	await openTab(host, "My texts");
	expect(host.querySelector("textarea.text-paste")).toBeNull();
	expect(host.textContent).toContain("1 of 500 texts");
	await done();
});

test("with no texts, My texts has an Add a text button that opens the form", async () => {
	const { host, done } = await render({ tauri: false });
	const add = [...host.querySelectorAll<HTMLButtonElement>(".text-actions button")].find((b) =>
		b.textContent?.includes("Add a text"),
	);
	expect(add?.querySelector("svg")).not.toBeNull();
	await act(async () => add?.click());
	await settle();
	expect(host.querySelector("textarea.text-paste")).not.toBeNull();
	await done();
});

test("a typing run hides the tabs, and Back returns to My texts", async () => {
	const { host, window, done } = await render({ tauri: false });
	await addText(host, window, "ねこがいます。", "Cat");
	await act(async () => button(host, "Type this text")?.click());
	await settle();
	expect(host.querySelector(".text-tabs")).toBeNull();
	await act(async () => button(host, "Back to my texts")?.click());
	await settle();
	expect(host.querySelector(".text-tabs")).not.toBeNull();
	expect(host.textContent).toContain("Cat");
	await done();
});

test("Ask an AI: Hiragana, Katakana and Kanji buttons change the rules in the copied prompt", async () => {
	const copied: string[] = [];
	const { host, window, done } = await render({ tauri: false });
	await openTab(host, "Add a text");
	Object.defineProperty(window.navigator, "clipboard", {
		configurable: true,
		value: { writeText: async (value: string) => copied.push(value) },
	});
	const picker = host.querySelector("fieldset.script-picker") as HTMLElement;
	const buttons = [...picker.querySelectorAll<HTMLButtonElement>("button")];
	expect(buttons.map((b) => b.textContent?.trim())).toEqual(["Hiragana", "Katakana", "Kanji"]);
	// All three start on, as Japanese is normally written, and each says so by icon and state.
	expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "true", "true"]);
	for (const b of buttons) expect(b.querySelector("svg")).not.toBeNull();
	const copy = async () => {
		await act(async () => button(host, "Copy the prompt")?.click());
		await settle();
		return copied[copied.length - 1];
	};
	expect(await copy()).toContain("as Japanese is normally written");
	// Katakana and Kanji off: hiragana only.
	await act(async () => buttons[1].click());
	await act(async () => buttons[2].click());
	expect(buttons.map((b) => b.getAttribute("aria-pressed"))).toEqual(["true", "false", "false"]);
	let prompt = await copy();
	expect(prompt).toContain("Use only hiragana. No katakana and no kanji.");
	expect(prompt).not.toContain("as Japanese is normally written");
	expect(prompt).toContain("No romaji, no furigana and no translation");
	// The last one on stays on.
	await act(async () => buttons[0].click());
	expect(buttons[0].getAttribute("aria-pressed")).toBe("true");
	// Katakana only.
	await act(async () => buttons[1].click());
	await act(async () => buttons[0].click());
	prompt = await copy();
	expect(prompt).toContain("Use only katakana");
	expect(prompt).not.toContain("Use only hiragana");
	// Kanji alone says the grammar kana are still needed, in the prompt and under the buttons.
	await act(async () => buttons[2].click());
	await act(async () => buttons[1].click());
	expect(picker.textContent).toContain("grammar needs");
	prompt = await copy();
	expect(prompt).toContain("Use mostly kanji, with only the hiragana that grammar needs");
	await done();
});

test("in Portuguese the script rules are in Portuguese", async () => {
	const copied: string[] = [];
	const { host, window, done } = await render({ tauri: false, language: "pt-BR" });
	await openTab(host, "Adicionar um texto");
	Object.defineProperty(window.navigator, "clipboard", {
		configurable: true,
		value: { writeText: async (value: string) => copied.push(value) },
	});
	const buttons = [...host.querySelectorAll<HTMLButtonElement>("fieldset.script-picker button")];
	await act(async () => buttons[1].click());
	await act(async () => buttons[2].click());
	await act(async () => button(host, "Copiar o pedido")?.click());
	await settle();
	expect(copied[0]).toContain("Use somente hiragana. Sem katakana e sem kanji.");
	await done();
});

test("A- and A+ size the text being typed, and the size is remembered", async () => {
	const { host, window, done } = await render({ tauri: false });
	await addText(host, window, "ねこ いぬ", "Animals");
	await act(async () => button(host, "Type this text")?.click());
	await settle();
	const run = () => host.querySelector<HTMLElement>(".text-run");
	const press = (label: string) =>
		act(async () =>
			host.querySelector<HTMLButtonElement>(`button[aria-label="${label}"]`)?.click(),
		);
	const scale = () => run()?.style.getPropertyValue("--text-scale");
	expect(scale()).toBe("1");
	await press("Larger text");
	await press("Larger text");
	expect(scale()).toBe("1.65");
	expect(window.localStorage.getItem("kanatype-text-size")).toBe("4");
	for (let i = 0; i < 4; i++) await press("Smaller text");
	expect(scale()).toBe("0.75");
	await press("Larger text");
	await press("Larger text");
	// Normal is not stored.
	expect(window.localStorage.getItem("kanatype-text-size")).toBeNull();
	await done();
});
