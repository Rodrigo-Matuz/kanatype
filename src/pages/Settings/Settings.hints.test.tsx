import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import App from "@/app/App";
import { LanguageProvider } from "@/i18n/LanguageProvider";

const keys = [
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

async function withSettings(
	touch: boolean,
	check: (host: HTMLElement, window: Window) => Promise<void>,
) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = keys.map((key) => [key, scope[key]] as const);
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
		matchMedia: () => ({ matches: touch }),
	});
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<MemoryRouter initialEntries={["/settings"]}>
						<App />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		await check(host, window);
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
}

const hintsSwitch = (host: HTMLElement) =>
	[...host.querySelectorAll<HTMLButtonElement>('button[role="switch"]')].find((button) =>
		button.getAttribute("aria-labelledby")?.endsWith("-hints"),
	);

test("Settings offers a keyboard hints switch that is remembered", async () => {
	await withSettings(false, async (host, window) => {
		expect(host.textContent).toContain("Keyboard hints");
		const toggle = hintsSwitch(host);
		if (!toggle) throw new Error("Missing keyboard hints switch");
		expect(toggle.getAttribute("aria-checked")).toBe("true");
		await act(async () => toggle.click());
		expect(window.localStorage.getItem("kanatype-keyboard-hints")).toBe("off");
		expect(hintsSwitch(host)?.getAttribute("aria-checked")).toBe("false");
		await act(async () => hintsSwitch(host)?.click());
		expect(window.localStorage.getItem("kanatype-keyboard-hints")).toBeNull();
	});
});

test("Settings has no keyboard hints switch on a touch screen, where they never show", async () => {
	await withSettings(true, async (host) => {
		expect(hintsSwitch(host)).toBeUndefined();
		expect(host.textContent).not.toContain("Keyboard hints");
	});
});
