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

test("tapping a reference card copies its character and shows a toast", async () => {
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
				<LanguageProvider initialLanguage="pt-BR">
					<MemoryRouter>
						<TablePage />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		const cards = [...host.querySelectorAll<HTMLButtonElement>("button.character-card")];
		const kanji = cards.find((card) => card.querySelector('[lang="ja"]')?.textContent === "日");
		if (!kanji) throw new Error("Missing 日 card");
		expect(kanji.textContent).toContain("Copiar para a área de transferência");
		await act(async () => kanji.click());
		expect(written).toEqual(["日"]);
		expect(host.querySelector(".toast")?.textContent).toBe("日 copiado");
		expect(host.querySelector("output.toast-region")?.getAttribute("aria-live")).toBe("polite");
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
});
