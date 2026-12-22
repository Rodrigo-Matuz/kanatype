import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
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

test("a page change names the page in the title and hands the focus to its content", async () => {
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
	const goTo = async (name: string) => {
		await act(async () =>
			host.querySelector<HTMLButtonElement>(".header-menu-toggle")?.click(),
		);
		const entry = [...host.querySelectorAll<HTMLButtonElement>("#header-menu button")].find(
			(button) => button.textContent?.includes(name),
		);
		if (!entry) throw new Error(`Missing menu entry ${name}`);
		await act(async () => entry.click());
		await act(async () => new Promise((resolve) => setTimeout(resolve, 100)));
	};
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
		expect(globalThis.document.title).toBe("KanaType — Japanese typing practice");
		await goTo("Results");
		expect(globalThis.document.title).toBe("Results · KanaType");
		// Compared as a boolean: a failed assertion on a node prints the whole document.
		expect(globalThis.document.activeElement === host.querySelector("main")).toBe(true);
		await goTo("Settings");
		expect(globalThis.document.title).toBe("Settings · KanaType");
		expect(globalThis.document.activeElement === host.querySelector("main")).toBe(true);
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		restoreGlobals(globals);
	}
});
