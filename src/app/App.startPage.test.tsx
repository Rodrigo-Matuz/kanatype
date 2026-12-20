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

/** Renders the app at `path` with the stored start page, and returns the page text. */
async function openAt(path: string, stored: string | null): Promise<string> {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = browserGlobals.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/" });
	if (stored) window.localStorage.setItem("kanatype-start-page", stored);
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
					<MemoryRouter initialEntries={[path]}>
						<App />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		return host.textContent ?? "";
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
}

test("the app opens on the chosen start page", async () => {
	expect(await openAt("/", "/table")).toContain("Character reference.");
});

test("practice stays the start when nothing is chosen, or the choice is invalid", async () => {
	expect(await openAt("/", null)).toContain("Learn one character at a time.");
	expect(await openAt("/", "/elsewhere")).toContain("Learn one character at a time.");
});

test("a link to a specific page is not redirected", async () => {
	expect(await openAt("/settings", "/table")).not.toContain("Character reference.");
});
