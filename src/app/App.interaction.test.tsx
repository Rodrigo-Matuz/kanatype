import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { getDataByTypes } from "../data";
import { getPracticePool } from "../data/practice-pool";
import { LanguageProvider, useLanguage } from "../i18n/LanguageProvider";
import App from "./App";

/** Switches the language from outside the page, as the settings page would, mid-practice. */
function PortugueseButton() {
	const { setLanguage } = useLanguage();
	return (
		<button type="button" className="test-portuguese" onClick={() => setLanguage("pt-BR")}>
			pt-BR
		</button>
	);
}

const browserGlobals = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
] as const;

function saveGlobals() {
	const scope = globalThis as unknown as Record<string, unknown>;
	return browserGlobals.map((key) => [key, scope[key]] as const);
}

function restoreGlobals(saved: ReturnType<typeof saveGlobals>) {
	const scope = globalThis as unknown as Record<string, unknown>;
	for (const [key, value] of saved) {
		if (value === undefined) delete scope[key];
		else scope[key] = value;
	}
}

test("changing language updates the mounted app and persists the choice", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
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
						<PortugueseButton />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		expect(host.textContent).toContain("Learn one character at a time.");
		await act(async () =>
			host.querySelector<HTMLButtonElement>(".header-menu-toggle")?.click(),
		);
		const settings = [...host.querySelectorAll<HTMLButtonElement>("#header-menu button")].find(
			(button) => button.textContent?.includes("Settings"),
		);
		if (!settings) throw new Error("Missing settings link");
		await act(async () => settings.click());
		const select = host.querySelector<HTMLSelectElement>(".setting-select");
		if (!select) throw new Error("Missing language dropdown");
		expect([...select.options].map((option) => option.textContent)).toContain(
			"Português (Brasil)",
		);
		await act(async () => {
			select.value = "pt-BR";
			select.dispatchEvent(new Event("change", { bubbles: true }));
		});
		expect(host.textContent).toContain("Configurações.");
		expect(window.localStorage.getItem("kanatype-language")).toBe("pt-BR");
		expect(window.document.documentElement.lang).toBe("pt-BR");
		await act(async () => host.querySelector<HTMLButtonElement>("button.brand-home")?.click());
		expect(host.textContent).toContain("Aprenda um caractere de cada vez.");
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});

test("switching language after a credited answer cancels the old advance without double credit", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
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
						<PortugueseButton />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		const firstGlyph = host.querySelector(".character-glyph")?.textContent;
		const item = getDataByTypes(["hiragana"]).find(
			(candidate) => candidate.type === "hiragana" && candidate.kana === firstGlyph,
		);
		if (!item || item.type !== "hiragana") throw new Error("Missing kana answer");
		const input = host.querySelector<HTMLInputElement>("#romaji-answer");
		if (!input) throw new Error("Missing answer input");
		await act(async () => {
			Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(
				input,
				item.romaji,
			);
			input.dispatchEvent(new Event("input", { bubbles: true }));
		});
		const form = host.querySelector(".answer-form");
		if (!form) throw new Error("Missing answer form");
		await act(async () => {
			form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
		});
		expect(host.textContent).toContain("1 answered");
		const portuguese = host.querySelector<HTMLButtonElement>(".test-portuguese");
		if (!portuguese) throw new Error("Missing language selector");
		await act(async () => portuguese.click());
		expect(host.textContent).toContain("1 respondidos");
		expect(host.querySelector(".character-glyph")?.textContent).not.toBe(firstGlyph);
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 650));
		});
		expect(host.textContent).toContain("1 respondidos");
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});

test("switching an untranslated N1 meaning question to Portuguese picks an eligible question", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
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
	const selection = { level: 1, scope: "exact" } as const;
	window.localStorage.setItem("kanatype-practice-selection", JSON.stringify(selection));
	const englishPool = getPracticePool(["kanji"], selection, "en");
	const index = englishPool.findIndex((item) => item.type === "kanji" && item.kanji === "藤");
	if (index < 0) throw new Error("Missing untranslated N1 fixture");
	const random = Math.random;
	Math.random = () => (index + 0.5) / englishPool.length;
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
						<PortugueseButton />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		const buttons = [...host.querySelectorAll<HTMLButtonElement>(".script-switcher button")];
		const kanji = buttons.find((button) => button.textContent === "Kanji");
		const hiragana = buttons.find((button) => button.textContent === "Hiragana");
		if (!kanji || !hiragana) throw new Error("Missing script toggles");
		await act(async () => {
			kanji.click();
		});
		await act(async () => {
			hiragana.click();
		});
		expect(host.querySelector(".character-glyph")?.textContent).toBe("藤");
		const portuguese = host.querySelector<HTMLButtonElement>(".test-portuguese");
		if (!portuguese) throw new Error("Missing language selector");
		await act(async () => portuguese.click());
		expect(host.querySelector(".character-glyph")?.textContent).not.toBe("藤");
		expect(host.textContent).toContain("950 perguntas de kanji");
		expect(host.textContent).toContain("SIGNIFICADO EM PORTUGUÊS");
	} finally {
		await act(async () => root.unmount());
		Math.random = random;
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});

test("choice mode: wrong picks turn red and break the streak, the correct pick turns green and advances", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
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
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	const hiragana = getDataByTypes(["hiragana"]);
	const readingOf = (glyph: string | null | undefined) => {
		const item = hiragana.find(
			(candidate) => candidate.type === "hiragana" && candidate.kana === glyph,
		);
		if (!item || item.type !== "hiragana") throw new Error(`Missing kana ${glyph}`);
		return item.romaji;
	};
	const options = () => [...host.querySelectorAll<HTMLButtonElement>(".choice-option")];
	const optionText = (button: HTMLButtonElement) =>
		button.querySelector(".choice-text")?.textContent ?? "";
	const glyph = () => host.querySelector(".character-glyph")?.textContent;
	const button = (label: string) => {
		const match = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
			(candidate) =>
				candidate.textContent?.trim() === label ||
				candidate.getAttribute("aria-label") === label,
		);
		if (!match) throw new Error(`Missing button ${label}`);
		return match;
	};
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<MemoryRouter>
						<App />
						<PortugueseButton />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		expect(host.querySelector("#romaji-answer")).not.toBeNull();
		await act(async () => button("Choose").click());
		expect(host.querySelector("#romaji-answer")).toBeNull();
		expect(options()).toHaveLength(4);
		expect(host.querySelector(".choice-grid")?.getAttribute("data-columns")).toBe("2");
		expect(JSON.parse(window.localStorage.getItem("kanatype-answer-settings") ?? "{}")).toEqual(
			{
				style: "choice",
				choices: 4,
				kanji: "meaning",
			},
		);

		// First question: answer correctly to build a streak.
		const firstGlyph = glyph();
		const correct = options().find((option) => optionText(option) === readingOf(firstGlyph));
		if (!correct) throw new Error("Correct option missing");
		await act(async () => correct.click());
		expect(correct.className).toContain("choice-correct");
		expect(options().every((option) => option.disabled)).toBe(true);
		expect(host.textContent).toContain("1 answered");
		expect(host.textContent).toContain("1 in a row");
		await act(async () => {
			await new Promise((resolve) => setTimeout(resolve, 650));
		});
		expect(glyph()).not.toBe(firstGlyph);
		expect(options().some((option) => option.disabled)).toBe(false);

		// Second question: a wrong pick stays red, breaks the streak, and allows a retry.
		const answer = readingOf(glyph());
		const wrong = options().find((option) => optionText(option) !== answer);
		if (!wrong) throw new Error("Wrong option missing");
		await act(async () => wrong.click());
		expect(wrong.className).toContain("choice-wrong");
		expect(wrong.disabled).toBe(true);
		expect(host.textContent).toContain("0 in a row");
		expect(host.textContent).toContain("Not quite");
		expect(options().filter((option) => !option.disabled)).toHaveLength(3);

		// Retry with the keyboard shortcut for the correct option.
		const index = options().findIndex((option) => optionText(option) === answer);
		await act(async () => {
			window.dispatchEvent(new window.KeyboardEvent("keydown", { key: String(index + 1) }));
		});
		expect(options()[index].className).toContain("choice-correct");
		expect(host.textContent).toContain("2 answered");
		expect(host.textContent).toContain("1 in a row");

		// Switching to 3×3 during the advance delay moves on and shows nine options.
		const answeredGlyph = glyph();
		await act(async () => button("9 options (3×3 grid)").click());
		expect(glyph()).not.toBe(answeredGlyph);
		expect(options()).toHaveLength(9);
		expect(host.querySelector(".choice-grid")?.getAttribute("data-columns")).toBe("3");
		expect(host.textContent).toContain("2 answered");
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});

test("choice mode survives switching an untranslated N1 question to Portuguese", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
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
	const selection = { level: 1, scope: "exact" } as const;
	window.localStorage.setItem("kanatype-practice-selection", JSON.stringify(selection));
	window.localStorage.setItem(
		"kanatype-answer-settings",
		JSON.stringify({ style: "choice", choices: 9 }),
	);
	const englishPool = getPracticePool(["kanji"], selection, "en");
	const index = englishPool.findIndex((item) => item.type === "kanji" && item.kanji === "藤");
	if (index < 0) throw new Error("Missing untranslated N1 fixture");
	const random = Math.random;
	Math.random = () => (index + 0.5) / englishPool.length;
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
						<PortugueseButton />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		const buttons = [...host.querySelectorAll<HTMLButtonElement>(".script-switcher button")];
		const kanji = buttons.find((button) => button.textContent === "Kanji");
		const hiragana = buttons.find((button) => button.textContent === "Hiragana");
		if (!kanji || !hiragana) throw new Error("Missing script toggles");
		await act(async () => {
			kanji.click();
		});
		await act(async () => {
			hiragana.click();
		});
		expect(host.querySelector(".character-glyph")?.textContent).toBe("藤");
		const portuguese = host.querySelector<HTMLButtonElement>(".test-portuguese");
		if (!portuguese) throw new Error("Missing language selector");
		await act(async () => portuguese.click());
		expect(host.querySelector(".character-glyph")?.textContent).not.toBe("藤");
		expect(host.textContent).toContain("950 perguntas de kanji");
		expect(host.textContent).toContain("SIGNIFICADO EM PORTUGUÊS");
		expect(host.querySelectorAll(".choice-option")).toHaveLength(9);
		expect(host.querySelectorAll(".choice-correct, .choice-wrong")).toHaveLength(0);
	} finally {
		await act(async () => root.unmount());
		Math.random = random;
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});

test("the header menu opens, closes on Escape or an outside tap, and closes after navigating", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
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
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	const toggle = () => {
		const button = host.querySelector<HTMLButtonElement>(".header-menu-toggle");
		if (!button) throw new Error("Missing menu toggle");
		return button;
	};
	const menuOpen = () => host.querySelector("#header-menu")?.classList.contains("is-open");
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<MemoryRouter>
						<App />
						<PortugueseButton />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		// Script toggles stay outside the menu for quick access.
		expect(host.querySelector("#header-menu .script-switcher")).toBeNull();
		// The menu holds the other pages; settings moved out of the header.
		const pageLinks = () =>
			[...host.querySelectorAll("#header-menu button")].map((button) => button.textContent);
		expect(pageLinks()).toEqual(["Text", "Cards", "Results", "Reference", "Settings"]);
		expect(host.querySelector(".app-header .language-switch, .app-header select")).toBeNull();
		expect(toggle().getAttribute("aria-expanded")).toBe("false");

		await act(async () => toggle().click());
		expect(menuOpen()).toBe(true);
		expect(toggle().getAttribute("aria-expanded")).toBe("true");
		expect(toggle().getAttribute("aria-label")).toBe("Close menu");
		await act(async () => {
			window.document.dispatchEvent(
				new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
			);
		});
		expect(menuOpen()).toBe(false);

		await act(async () => toggle().click());
		await act(async () => {
			window.document.body.dispatchEvent(
				new window.PointerEvent("pointerdown", { bubbles: true }),
			);
		});
		expect(menuOpen()).toBe(false);

		await act(async () => toggle().click());
		const reference = [...host.querySelectorAll<HTMLButtonElement>("#header-menu button")].find(
			(button) => button.textContent?.includes("Reference"),
		);
		if (!reference) throw new Error("Missing reference button");
		await act(async () => reference.click());
		expect(host.textContent).toContain("Character reference.");
		expect(menuOpen()).toBe(false);
		expect(pageLinks()).toEqual(["Practice", "Text", "Cards", "Results", "Settings"]);
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});

test("answers are recorded in the background progress store in both answer modes", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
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
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	const hiragana = getDataByTypes(["hiragana"]);
	const glyph = () => host.querySelector(".character-glyph")?.textContent ?? "";
	const readingOf = (kana: string) => hiragana.find((item) => item.kana === kana)?.romaji ?? "";
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<MemoryRouter>
						<App />
						<PortugueseButton />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		// Typed: one wrong attempt, then the right answer.
		const typed = glyph();
		const input = host.querySelector<HTMLInputElement>("#romaji-answer");
		const form = host.querySelector(".answer-form");
		if (!input || !form) throw new Error("Missing answer form");
		for (const answer of ["zzz", readingOf(typed)]) {
			await act(async () => {
				Object.getOwnPropertyDescriptor(
					window.HTMLInputElement.prototype,
					"value",
				)?.set?.call(input, answer);
				input.dispatchEvent(new Event("input", { bubbles: true }));
			});
			await act(async () => {
				form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
			});
		}
		// Choice: switch modes (moves on to the next prompt) and pick the right option first try.
		const choose = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
			(button) => button.textContent?.trim() === "Choose",
		);
		if (!choose) throw new Error("Missing Choose");
		await act(async () => choose.click());
		const picked = glyph();
		const option = [...host.querySelectorAll<HTMLButtonElement>(".choice-option")].find(
			(button) => button.querySelector(".choice-text")?.textContent === readingOf(picked),
		);
		if (!option) throw new Error("Missing correct option");
		await act(async () => option.click());
	} finally {
		await act(async () => root.unmount());
	}
	try {
		const saved = JSON.parse(window.localStorage.getItem("kanatype-progress-v1") ?? "null");
		expect(saved.version).toBe(1);
		const entries = Object.entries(saved.prompts) as [
			string,
			{ lapses: number; recall: number; confusions: Record<string, number> },
		][];
		const failed = entries.find(([, stats]) => stats.lapses === 1);
		expect(failed?.[1].confusions).toEqual({ zzz: 1 });
		expect(saved.recent.map((entry: { firstTry: boolean | null }) => entry.firstTry)).toEqual([
			false,
			true,
		]);
		// The grid success did not count as recall.
		const chosen = entries.find(([, stats]) => stats.lapses === 0);
		expect(chosen?.[1].recall).toBe(0.1);
	} finally {
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});

test("delete all learning data, on the data page, explains itself in a dialog, then clears the stored progress", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
	window.localStorage.setItem(
		"kanatype-progress-v1",
		JSON.stringify({ version: 1, counter: 3, prompts: {}, contrast: [], recent: [] }),
	);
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
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	const buttonByName = (name: string) =>
		[...host.querySelectorAll<HTMLButtonElement>(".settings-content button")].find(
			(button) =>
				button.getAttribute("aria-label") === name || button.textContent?.trim() === name,
		);
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<MemoryRouter initialEntries={["/settings/data"]}>
						<App />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		const reset = buttonByName("Delete all learning data");
		if (!reset) throw new Error("Missing reset button");
		await act(async () => reset.click());
		const dialog = () => host.querySelector<HTMLElement>('[role="alertdialog"]');
		// The dialog explains the algorithm and privacy; nothing is cleared until confirmed.
		expect(dialog()?.textContent).toContain("practice algorithm's progress");
		expect(dialog()?.textContent).toContain("only on this device");
		expect(window.localStorage.getItem("kanatype-progress-v1")).not.toBeNull();
		const inDialog = (name: string) =>
			[...(dialog()?.querySelectorAll("button") ?? [])].find(
				(button) => button.textContent?.trim() === name,
			);
		await act(async () => inDialog("Cancel")?.click());
		expect(dialog()).toBeNull();
		expect(window.localStorage.getItem("kanatype-progress-v1")).not.toBeNull();

		await act(async () => buttonByName("Delete all learning data")?.click());
		await act(async () => inDialog("Delete all learning data")?.click());
		expect(dialog()).toBeNull();
		expect(window.localStorage.getItem("kanatype-progress-v1")).toBeNull();
		expect(host.querySelector(".toast")?.textContent).toBe("Learning data deleted");
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});

test("the Kanji answer dropdown: readings need no translation, meanings do, and it changes what is asked", async () => {
	const globals = saveGlobals();
	const window = new Window({ url: "http://localhost/#/" });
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
	const selection = { level: 1, scope: "exact" } as const;
	window.localStorage.setItem("kanatype-practice-selection", JSON.stringify(selection));
	window.localStorage.setItem(
		"kanatype-answer-settings",
		JSON.stringify({ style: "type", choices: 4, kanji: "hiragana" }),
	);
	const englishPool = getPracticePool(["kanji"], selection, "en");
	const index = englishPool.findIndex((item) => item.type === "kanji" && item.kanji === "藤");
	if (index < 0) throw new Error("Missing untranslated N1 fixture");
	const random = Math.random;
	Math.random = () => (index + 0.5) / englishPool.length;
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	try {
		await act(async () => {
			root.render(
				<LanguageProvider initialLanguage="pt-BR">
					<MemoryRouter>
						<App />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		const buttons = [...host.querySelectorAll<HTMLButtonElement>(".script-switcher button")];
		const find = (label: string) => buttons.find((button) => button.textContent === label);
		await act(async () => find("Kanji")?.click());
		await act(async () => find("Hiragana")?.click());
		// In Portuguese, asked for a reading, even a kanji with no Portuguese meaning is on offer.
		expect(host.querySelector(".character-glyph")?.textContent).toBe("藤");
		expect(host.textContent).toContain("Como se lê este caractere N1?");
		expect(host.textContent).toContain("LEITURA EM HIRAGANA");
		expect(host.textContent).toContain("1.232 perguntas de kanji");
		const select = host.querySelector<HTMLSelectElement>("#kanji-answer");
		if (!select) throw new Error("Missing the kanji answer dropdown");
		expect([...select.options].map((option) => option.textContent)).toEqual([
			"Significado",
			"Leitura em romaji",
			"Leitura em hiragana",
			"Leitura em katakana",
		]);
		// Typing the reading in hiragana is right; in romaji it is not, for this question.
		const input = host.querySelector<HTMLInputElement>("#romaji-answer");
		if (!input) throw new Error("Missing the answer field");
		const typeAnswer = async (value: string) => {
			await act(async () => {
				const setter = Object.getOwnPropertyDescriptor(
					window.HTMLInputElement.prototype,
					"value",
				)?.set;
				setter?.call(input, value);
				input.dispatchEvent(
					new window.Event("input", { bubbles: true }) as unknown as Event,
				);
			});
			await act(async () => {
				host.querySelector<HTMLFormElement>(".answer-form")?.requestSubmit();
			});
		};
		await typeAnswer("fuji");
		expect(host.textContent).toContain("Ainda não");
		await typeAnswer("ふじ");
		expect(host.textContent).toContain("Correto!");
		// Choosing Meaning needs a translation: the untranslated kanji gives way to one that has it.
		await act(async () => {
			select.value = "meaning";
			select.dispatchEvent(new window.Event("change", { bubbles: true }) as unknown as Event);
		});
		expect(
			JSON.parse(window.localStorage.getItem("kanatype-answer-settings") ?? "{}").kanji,
		).toBe("meaning");
		expect(host.textContent).toContain("SIGNIFICADO EM PORTUGUÊS");
		expect(host.textContent).toContain("950 perguntas de kanji");
		expect(host.querySelector(".character-glyph")?.textContent).not.toBe("藤");
	} finally {
		await act(async () => root.unmount());
		Math.random = random;
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});
