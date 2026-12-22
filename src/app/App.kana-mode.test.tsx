import { expect, setSystemTime, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { kanaPairs } from "../data/pairs";
import { LanguageProvider } from "../i18n/LanguageProvider";
import App from "./App";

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

test("the kana mode appears with both kana on, shows pairs, and a pair answer credits both scripts", async () => {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = browserGlobals.map((key) => [key, scope[key]] as const);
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
	const buttonNamed = (name: string) =>
		[...host.querySelectorAll<HTMLButtonElement>("button")].find(
			(button) => button.textContent?.trim() === name,
		);
	const click = async (name: string) => {
		const button = buttonNamed(name);
		if (!button) throw new Error(`Missing button ${name}`);
		await act(async () => button.click());
	};
	let pairGlyphs: string[] = [];
	let saved1: string | null = null;
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<MemoryRouter>
						<App />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		// Hiragana alone: nothing to pair.
		expect(host.querySelector(".kana-mode-controls")).toBeNull();
		await click("Katakana");
		expect(host.querySelector(".kana-mode-controls")).not.toBeNull();
		expect(host.querySelector(".character-pair")).toBeNull();

		await click("Paired");
		expect(window.localStorage.getItem("kanatype-kana-mode")).toBe("paired");
		expect(host.querySelector(".character-pair")).not.toBeNull();
		expect(host.querySelector(".practice-card-top span")?.textContent).toBe("PAIR");
		expect(host.textContent).toContain("How are these read?");

		pairGlyphs = [...host.querySelectorAll(".pair-glyph")].map(
			(node) => node.textContent ?? "",
		);
		const pair = kanaPairs.find((item) => item.hiragana === pairGlyphs[0]);
		if (!pair) throw new Error("Unknown pair on screen");
		expect(pairGlyphs[1]).toBe(pair.katakana);
		const input = host.querySelector<HTMLInputElement>("#romaji-answer");
		const form = host.querySelector(".answer-form");
		if (!input || !form) throw new Error("Missing answer form");
		await act(async () => {
			Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(
				input,
				pair.romaji,
			);
			input.dispatchEvent(new Event("input", { bubbles: true }));
		});
		await act(async () => {
			form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
		});
		expect(host.textContent).toContain("1 answered");

		// Speed tracking is off until asked for, and a minute without an answer switches it off.
		// (The answered pair moves on after a moment; only then can the next one be skipped.)
		await act(async () => new Promise((resolve) => setTimeout(resolve, 900)));
		// Read now (the save waits 800 ms): later random draws can meet the same kana again.
		saved1 = window.localStorage.getItem("kanatype-progress-v1");
		const tracking = () => host.querySelector<HTMLButtonElement>(".speed-track [role=switch]");
		expect(tracking()?.getAttribute("aria-checked")).toBe("false");
		// The (i) says what it does, and that it is off at every launch.
		const about = host.querySelector<HTMLButtonElement>(".speed-track .info-button");
		await act(async () => about?.click());
		expect(host.querySelector(".speed-track .info-panel")?.textContent).toContain("Always off");
		await act(async () => tracking()?.click());
		expect(tracking()?.getAttribute("aria-checked")).toBe("true");
		setSystemTime(new Date(Date.now() + 61_000));
		await click("Skip");
		expect(tracking()?.getAttribute("aria-checked")).toBe("false");
		expect(host.querySelector(".toast")?.textContent).toContain("you were away");
		setSystemTime();

		// A wrong answer is marked for a screen reader and with a shape, not only in red.
		const field = host.querySelector<HTMLInputElement>("#romaji-answer");
		if (!field) throw new Error("Missing answer field");
		expect(field.getAttribute("aria-invalid")).toBeNull();
		await act(async () => {
			Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype, "value")?.set?.call(
				field,
				"zzz",
			);
			field.dispatchEvent(new Event("input", { bubbles: true }));
		});
		await act(async () => {
			host.querySelector(".answer-form")?.dispatchEvent(
				new Event("submit", { bubbles: true, cancelable: true }),
			);
		});
		expect(field.getAttribute("aria-invalid")).toBe("true");
		expect(host.querySelector(".answer-mark")).not.toBeNull();

		// Back to mixed: single glyphs again. Turning one script off removes the control.
		await click("Mixed");
		expect(host.querySelector(".character-pair")).toBeNull();
		expect(window.localStorage.getItem("kanatype-kana-mode")).toBeNull();
		await click("Paired");
		await click("Katakana");
		expect(host.querySelector(".kana-mode-controls")).toBeNull();
		expect(host.querySelector(".character-pair")).toBeNull();
	} finally {
		setSystemTime();
		await act(async () => root.unmount());
	}
	try {
		const progress = JSON.parse(saved1 ?? "null");
		const [hiragana, katakana] = pairGlyphs;
		const prompts = progress.prompts as Record<string, { recall: number; seen: number }>;
		expect(prompts[`pair:${hiragana}`].seen).toBe(1);
		expect(prompts[`pair:${hiragana}`].recall).toBeGreaterThan(0.1);
		expect(prompts[`hiragana:${hiragana}`].recall).toBeGreaterThan(0.1);
		expect(prompts[`katakana:${katakana}`].recall).toBeGreaterThan(0.1);
		expect(prompts[`hiragana:${hiragana}`].recall).toBeLessThan(
			prompts[`pair:${hiragana}`].recall,
		);
		expect(prompts[`hiragana:${hiragana}`].seen).toBe(0);
	} finally {
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
});
