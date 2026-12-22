import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import App from "@/app/App";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { backTarget } from "./NotFound";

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

async function withApp(
	entries: string[],
	index: number,
	check: (host: HTMLElement) => Promise<void>,
) {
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
	try {
		await act(async () => {
			root.render(
				<LanguageProvider initialLanguage="en">
					<MemoryRouter initialEntries={entries} initialIndex={index}>
						<App />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		await check(host);
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
}

const backButton = (host: HTMLElement) =>
	[...host.querySelectorAll<HTMLButtonElement>(".notfound-actions button")][0];

test("an unknown address shows the 404 page with Japanese text and a way back", async () => {
	await withApp(["/no/such/page"], 0, async (host) => {
		expect(host.querySelector(".notfound-main")).toBeTruthy();
		expect(host.querySelector(".notfound-mark")?.textContent).toBe("44");
		expect(host.querySelector("h1")?.textContent).toBe("Page not found.");
		expect(host.querySelector('.notfound-main [lang="ja"]')?.textContent).toBe(
			"ページが見つかりません",
		);
		expect(backButton(host)?.textContent).toContain("Go back");
	});
});

test("known pages are not shown as 404", async () => {
	await withApp(["/table"], 0, async (host) => {
		expect(host.querySelector(".notfound-main")).toBeNull();
	});
});

test("Go back returns to the page before, when the app has one", async () => {
	await withApp(["/table", "/gone"], 1, async (host) => {
		expect(host.querySelector(".notfound-main")).toBeTruthy();
		await act(async () => backButton(host).click());
		expect(host.querySelector(".notfound-main")).toBeNull();
		expect(host.textContent).toContain("Character reference.");
	});
});

test("Go back from a bad address opened directly goes to the start", async () => {
	await withApp(["/gone"], 0, async (host) => {
		await act(async () => backButton(host).click());
		expect(host.querySelector(".notfound-main")).toBeNull();
		expect(host.textContent).toContain("Learn one character at a time.");
	});
});

test("the first location of a router never leaves the app", () => {
	expect(backTarget("default")).toBe("/");
	expect(backTarget("a1b2c3")).toBe(-1);
});
