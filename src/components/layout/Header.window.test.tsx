import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import Header from "./Header";
import { ScrollToTop } from "./ScrollToTop";

const keys = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"isTauri",
	"__TAURI_INTERNALS__",
	"IS_REACT_ACT_ENVIRONMENT",
] as const;
const scope = globalThis as unknown as Record<string, unknown>;
const saved = keys.map((key) => [key, scope[key]] as const);

afterEach(() => {
	for (const [key, value] of saved) {
		if (value === undefined) delete scope[key];
		else scope[key] = value;
	}
});

async function mount(
	options: { desktop: boolean; hidden?: boolean; chrome?: boolean },
	view: React.ReactNode,
) {
	const window = new Window({
		url: "http://localhost/#/settings",
		settings: { navigator: { userAgent: "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Test" } },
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
	if (options.desktop) {
		scope.isTauri = true;
		// The Tauri API reads its internals from `window`.
		(window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {
			metadata: { currentWindow: { label: "main" }, currentWebview: { label: "main" } },
		};
	}
	if (options.hidden) window.localStorage.setItem("kanatype-window-buttons", "hidden");
	if (options.chrome) window.document.documentElement.dataset.windowChrome = "true";
	const { createRoot } = await import("react-dom/client");
	const host = window.document.createElement("div");
	window.document.body.append(host);
	const root = createRoot(host as unknown as Element);
	await act(async () => {
		root.render(
			<LanguageProvider initialLanguage="en">
				<MemoryRouter>{view}</MemoryRouter>
			</LanguageProvider>,
		);
	});
	return {
		host: host as unknown as HTMLElement,
		window,
		done: async () => {
			await act(async () => root.unmount());
			window.happyDOM.cancelAsync();
		},
	};
}

test("desktop app: the header is fixed, its height is shared, and the window buttons are in it", async () => {
	const { host, window, done } = await mount({ desktop: true }, <Header mode="settings" />);
	const header = host.querySelector(".app-header") as HTMLElement;
	expect(header.getAttribute("data-desktop")).toBe("true");
	expect(header.getAttribute("data-window-buttons")).toBe("true");
	expect(
		[...host.querySelectorAll(".window-controls button")].map((b) =>
			b.getAttribute("aria-label"),
		),
	).toEqual(["Minimize window", "Toggle maximize", "Close window"]);
	// The page's scrolling area starts below the header, so it must know how tall the header is.
	expect(window.document.documentElement.style.getPropertyValue("--header-h")).not.toBe("");
	await done();
});

test("desktop app with the window buttons hidden in Settings: still fixed, no buttons", async () => {
	const { host, done } = await mount({ desktop: true, hidden: true }, <Header mode="settings" />);
	const header = host.querySelector(".app-header") as HTMLElement;
	expect(header.getAttribute("data-desktop")).toBe("true");
	expect(header.getAttribute("data-window-buttons")).toBeNull();
	expect(host.querySelector(".window-controls")).toBeNull();
	await done();
});

test("browser and phone: the header leaves on the way down and returns on the way up", async () => {
	const { host, window, done } = await mount({ desktop: false }, <Header mode="settings" />);
	const header = host.querySelector(".app-header") as HTMLElement;
	expect(header.getAttribute("data-desktop")).toBeNull();
	expect(header.getAttribute("data-window-buttons")).toBeNull();
	// Sticky things below it need its height too.
	expect(window.document.documentElement.style.getPropertyValue("--header-h")).toBe("0px");
	const scrollTo = async (y: number) => {
		await act(async () => {
			Object.defineProperty(window, "scrollY", { value: y, configurable: true });
			window.dispatchEvent(new window.Event("scroll"));
		});
		return header.hasAttribute("data-hidden");
	};
	expect(await scrollTo(400)).toBe(true);
	expect(await scrollTo(380)).toBe(false);
	await done();
});

test("back to top follows the page into the desktop app's scrolling area", async () => {
	const { host, window, done } = await mount(
		{ desktop: true, chrome: true },
		<div className="app-shell">
			<ScrollToTop />
		</div>,
	);
	const shell = host.querySelector(".app-shell") as HTMLElement;
	let top = 0;
	const scrolled: unknown[] = [];
	Object.defineProperties(shell, {
		scrollTop: {
			get: () => top,
			set: (value: number) => {
				top = value;
			},
		},
		clientHeight: { value: 600 },
		scrollTo: { value: (options: unknown) => void scrolled.push(options) },
	});
	const scrollTo = async (y: number) => {
		top = y;
		await act(async () => {
			shell.dispatchEvent(new window.Event("scroll") as unknown as Event);
		});
	};
	await scrollTo(1500);
	expect(host.querySelector(".scroll-top")).toBeNull();
	await scrollTo(1400); // a short way back up: the reader is heading to the top
	const button = host.querySelector(".scroll-top") as HTMLButtonElement;
	expect(button).toBeTruthy();
	await act(async () => button.click());
	expect(scrolled).toHaveLength(1);
	expect((scrolled[0] as { top: number }).top).toBe(0);
	await done();
});
