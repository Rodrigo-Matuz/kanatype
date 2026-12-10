import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
import { getDataByTypes } from "./data";
import { LanguageProvider } from "./i18n/LanguageProvider";
import { WIDE_LAYOUT_QUERY } from "./lib/layout";

const browserGlobals = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
	"matchMedia",
] as const;

/** A window whose width can be changed: the wide layout query follows `screen.wide`. */
function screenWithWidth(wide: boolean) {
	const screen = { wide, listeners: new Set<() => void>() };
	const matchMedia = (query: string) => ({
		get matches() {
			return query === WIDE_LAYOUT_QUERY && screen.wide;
		},
		addEventListener: (_: string, listener: () => void) => screen.listeners.add(listener),
		removeEventListener: (_: string, listener: () => void) => screen.listeners.delete(listener),
	});
	return { screen, matchMedia };
}

async function mount(wide: boolean) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = browserGlobals.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/" });
	const { screen, matchMedia } = screenWithWidth(wide);
	Object.assign(globalThis, {
		window,
		document: window.document,
		navigator: window.navigator,
		localStorage: window.localStorage,
		HTMLElement: window.HTMLElement,
		Node: window.Node,
		Event: window.Event,
		IS_REACT_ACT_ENVIRONMENT: true,
		matchMedia,
	});
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => {
		root.render(
			<LanguageProvider>
				<MemoryRouter>
					<App />
				</MemoryRouter>
			</LanguageProvider>,
		);
	});
	const cleanup = async () => {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	};
	const resize = (nowWide: boolean) =>
		act(async () => {
			screen.wide = nowWide;
			for (const listener of screen.listeners) listener();
		});
	return { host, window, cleanup, resize };
}

test("wide: the prompt and the response are two slots, prompt first in the DOM", async () => {
	const ui = await mount(true);
	try {
		const frame = ui.host.querySelector(".practice-frame");
		expect(ui.host.querySelector(".practice-main")?.getAttribute("data-layout")).toBe("wide");
		expect(frame?.getAttribute("data-format")).toBe("type");
		const [prompt, response] = [...(frame?.children ?? [])];
		expect(prompt?.classList.contains("prompt-slot")).toBe(true);
		expect(response?.classList.contains("response-slot")).toBe(true);
		// The prompt slot holds the card top and the glyph, and nothing to answer with.
		expect(prompt?.querySelector(".character-glyph")).not.toBeNull();
		expect(prompt?.querySelector("input, button")).toBeNull();
		// The response slot holds the controls, then the answer, then the counts.
		const order = [".practice-controls", ".answer-area", ".practice-stats"].map((selector) => {
			const found = response?.querySelector(selector);
			if (!found) throw new Error(`Missing ${selector}`);
			return found;
		});
		expect(order[0].compareDocumentPosition(order[1]) & 4).toBeTruthy();
		expect(order[1].compareDocumentPosition(order[2]) & 4).toBeTruthy();
		expect(response?.querySelector(".answer-mode-controls")).not.toBeNull();
	} finally {
		await ui.cleanup();
	}
});

test("narrow: the single column is as before, controls above one card", async () => {
	const ui = await mount(false);
	try {
		expect(ui.host.querySelector(".practice-frame")).toBeNull();
		const main = ui.host.querySelector(".practice-main");
		expect(main?.getAttribute("data-layout")).toBe("narrow");
		const kinds = [...(main?.children ?? [])].map((child) => child.className);
		expect(kinds).toEqual([
			"practice-intro",
			"answer-mode-controls",
			"practice-card",
			"practice-stats",
		]);
		expect(main?.querySelector(".practice-card .answer-area")).not.toBeNull();
	} finally {
		await ui.cleanup();
	}
});

test("the column ratio follows the answer format, and answering works in the wide layout", async () => {
	const ui = await mount(true);
	try {
		const click = async (name: string) => {
			const button = [...ui.host.querySelectorAll<HTMLButtonElement>("button")].find(
				(entry) => entry.textContent?.trim() === name,
			);
			if (!button) throw new Error(`Missing ${name}`);
			await act(async () => button.click());
		};
		await click("Choose");
		expect(ui.host.querySelector(".practice-frame")?.getAttribute("data-format")).toBe(
			"choice-4",
		);
		await click("3×3");
		expect(ui.host.querySelector(".practice-frame")?.getAttribute("data-format")).toBe(
			"choice-9",
		);
		await click("Type");
		const glyph = ui.host.querySelector(".prompt-slot .character-glyph")?.textContent;
		const kana = getDataByTypes(["hiragana"]).find((item) => item.kana === glyph);
		if (!kana) throw new Error("Unknown glyph on screen");
		const input = ui.host.querySelector<HTMLInputElement>("#romaji-answer");
		const form = ui.host.querySelector(".answer-form");
		if (!input || !form) throw new Error("Missing answer form");
		await act(async () => {
			Object.getOwnPropertyDescriptor(
				ui.window.HTMLInputElement.prototype,
				"value",
			)?.set?.call(input, kana.romaji);
			input.dispatchEvent(new Event("input", { bubbles: true }));
		});
		await act(async () => {
			form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
		});
		expect(ui.host.querySelector(".response-slot .practice-stats")?.textContent).toContain(
			"1 answered",
		);
	} finally {
		await ui.cleanup();
	}
});

test("crossing the breakpoint switches the arrangement and keeps the session", async () => {
	const ui = await mount(false);
	try {
		const glyph = () => ui.host.querySelector(".character-glyph")?.textContent;
		const before = glyph();
		await ui.resize(true);
		expect(ui.host.querySelector(".practice-frame")).not.toBeNull();
		expect(glyph()).toBe(before);
		await ui.resize(false);
		expect(ui.host.querySelector(".practice-frame")).toBeNull();
		expect(glyph()).toBe(before);
	} finally {
		await ui.cleanup();
	}
});
