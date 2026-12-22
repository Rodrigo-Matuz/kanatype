import { expect, setSystemTime, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { getDataByTypes } from "../data";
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

test("speed tracking works with one script, and times a typed answer to its first key", async () => {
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
	const start = Date.now();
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
		const toggle = () => host.querySelector<HTMLButtonElement>(".speed-track [role=switch]");
		expect(toggle()?.getAttribute("aria-checked")).toBe("false");
		await act(async () => toggle()?.click());
		// The question on screen when it was switched on is not timed: go to the next one.
		const skip = [...host.querySelectorAll<HTMLButtonElement>("button")].find(
			(button) => button.textContent?.trim() === "Skip",
		);
		await act(async () => skip?.click());
		await act(async () => new Promise((resolve) => setTimeout(resolve, 700)));

		const glyph = host.querySelector(".character-display")?.textContent ?? "";
		// The longest match: ひゅ is not ひ.
		const item = getDataByTypes(["hiragana"])
			.filter((entry) => entry.type === "hiragana" && glyph.includes(entry.kana))
			.sort((x, y) =>
				y.type === "hiragana" && x.type === "hiragana" ? y.kana.length - x.kana.length : 0,
			)[0];
		if (item?.type !== "hiragana") throw new Error(`Unknown prompt ${glyph}`);
		const input = host.querySelector<HTMLInputElement>("#romaji-answer");
		if (!input) throw new Error("Missing answer field");
		const type = (value: string) =>
			act(async () => {
				Object.getOwnPropertyDescriptor(
					window.HTMLInputElement.prototype,
					"value",
				)?.set?.call(input, value);
				input.dispatchEvent(new Event("input", { bubbles: true }));
			});
		const shown = Date.now();
		setSystemTime(new Date(shown + 3000));
		await type(item.romaji.slice(0, 1));
		setSystemTime(new Date(shown + 20_000));
		await type(item.romaji);
		await act(async () => {
			host.querySelector(".answer-form")?.dispatchEvent(
				new Event("submit", { bubbles: true, cancelable: true }),
			);
		});
		setSystemTime();
		await act(async () => new Promise((resolve) => setTimeout(resolve, 900)));
		const progress = JSON.parse(window.localStorage.getItem("kanatype-progress-v1") ?? "null");
		const average: number = progress.speed.kana.type.avgMs;
		// Three seconds to the first key (plus the time the test itself took), not twenty.
		expect(average).toBeGreaterThanOrEqual(3000);
		expect(average).toBeLessThan(3000 + (Date.now() - start));
	} finally {
		setSystemTime();
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
});
