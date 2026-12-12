import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import TablePage from "./Table";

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

test("the copy switch makes a tapped kanji copy its level, readings and meanings", async () => {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = browserGlobals.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/table" });
	const written: string[] = [];
	Object.defineProperty(window.navigator, "clipboard", {
		configurable: true,
		value: { writeText: async (text: string) => written.push(text) },
	});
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
				<LanguageProvider initialLanguage="en">
					<MemoryRouter>
						<TablePage />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		const card = () =>
			[...host.querySelectorAll<HTMLButtonElement>("button.character-card")].find(
				(button) => button.querySelector('[lang="ja"]')?.textContent === "日",
			) as HTMLButtonElement;
		const toggle = host.querySelector<HTMLButtonElement>('button[role="switch"]');
		if (!toggle) throw new Error("Missing the copy switch");
		expect(toggle.getAttribute("aria-checked")).toBe("false");
		expect(toggle.getAttribute("aria-labelledby")).toBe("copy-all-title");
		await act(async () => card().click());
		expect(written).toEqual(["日"]);

		await act(async () => toggle.click());
		expect(toggle.getAttribute("aria-checked")).toBe("true");
		expect(window.localStorage.getItem("kanatype-reference-copy-all")).toBe("on");
		await act(async () => card().click());
		expect(written[1]).toBe(
			"N5 日 ひ, -び, -か, ニチ, ジツ, day, sun, Japan, counter for days",
		);

		await act(async () => toggle.click());
		await act(async () => card().click());
		expect(written[2]).toBe("日");
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
});
