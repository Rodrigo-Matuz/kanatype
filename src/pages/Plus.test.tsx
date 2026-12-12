import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import App from "@/App";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import packageJson from "../../package.json";

const names = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
	"matchMedia",
	"location",
] as const;

afterEach(() => {
	delete process.env.VITE_DISTRIBUTION;
});

async function at(
	path: string,
	check: (host: HTMLElement, window: Window, location: { href: string }) => Promise<void>,
	setup?: (window: Window) => void,
) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = names.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/" });
	setup?.(window);
	const location = { href: "" };
	Object.assign(globalThis, {
		window,
		document: window.document,
		navigator: window.navigator,
		localStorage: window.localStorage,
		HTMLElement: window.HTMLElement,
		Node: window.Node,
		Event: window.Event,
		IS_REACT_ACT_ENVIRONMENT: true,
		matchMedia: () => ({ matches: false }),
		location,
	});
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<MemoryRouter initialEntries={[path]}>
						<App />
					</MemoryRouter>
				</LanguageProvider>,
			);
		});
		await check(host, window, location);
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
}

const click = (el: Element | null | undefined) => act(async () => (el as HTMLElement).click());
const banner = (host: HTMLElement) => host.querySelector(".plus-banner");

test("the notice appears at the top of Settings and Results, and on no other page", async () => {
	for (const path of ["/settings", "/results"]) {
		await at(path, async (host) => {
			const notice = banner(host);
			expect(notice, path).not.toBeNull();
			// It is the very first thing on the page, above the header.
			const shell = host.querySelector(".app-shell");
			expect(shell?.firstElementChild).toBe(notice);
			const link = notice?.querySelector("a");
			expect(link?.getAttribute("href")).toContain("/settings/plus");
			expect(notice?.textContent).toContain("KanaType Plus is coming");
			expect(notice?.textContent).not.toMatch(/available|buy|price|\$/i);
		});
	}
	for (const path of [
		"/",
		"/table",
		"/text",
		"/cards",
		"/settings/data",
		"/settings/plus",
		"/nowhere",
	]) {
		await at(path, async (host) => {
			expect(banner(host), path).toBeNull();
		});
	}
});

test("closing the notice keeps it away until the next version", async () => {
	await at("/settings", async (host, window) => {
		const close = banner(host)?.querySelector(".plus-banner-close");
		expect(close?.getAttribute("aria-label")).toBe("Close this notice until the next version");
		await click(close);
		expect(banner(host)).toBeNull();
		expect(window.localStorage.getItem("kanatype-plus-notice")).toBe(packageJson.version);
	});
	// Closed for this version: not shown, on either page.
	await at(
		"/results",
		async (host) => {
			expect(banner(host)).toBeNull();
		},
		(window) => window.localStorage.setItem("kanatype-plus-notice", packageJson.version),
	);
	// Closed for an older version: shown again.
	await at(
		"/settings",
		async (host) => {
			expect(banner(host)).not.toBeNull();
		},
		(window) => window.localStorage.setItem("kanatype-plus-notice", "0.0.1"),
	);
});

test("in a store build there is no notice, no Plus page content, no Plus row and no donation links", async () => {
	for (const store of ["play", "appstore"]) {
		process.env.VITE_DISTRIBUTION = store;
		await at("/settings", async (host) => {
			expect(banner(host), store).toBeNull();
			const text = host.textContent ?? "";
			expect(text).not.toContain("Support the project");
			expect(text).not.toContain("Ko-fi");
			expect(text).not.toContain("KanaType Plus");
			expect(host.innerHTML).not.toContain("ko-fi.com");
		});
		await at("/settings/plus", async (host) => {
			expect(host.textContent).not.toContain("What Plus may offer");
			expect(host.querySelector(".plus-rows")).toBeNull();
		});
	}
	delete process.env.VITE_DISTRIBUTION;
	await at("/settings", async (host) => {
		expect(host.textContent).toContain("Support the project");
		expect(host.textContent).toContain("KanaType Plus");
	});
});

test("the Settings About section links to the Plus page", async () => {
	await at("/settings", async (host) => {
		const link = [...host.querySelectorAll("a.setting-link")].find((a) =>
			a.getAttribute("href")?.includes("/settings/plus"),
		);
		expect(link?.textContent).toBe("See what's planned");
		expect(link?.classList.contains("plus-shiny")).toBe(true);
		expect(link?.querySelector("svg")).not.toBeNull();
		expect(link?.getAttribute("aria-describedby")).toBeTruthy();
		const described = host.querySelector(`[id="${link?.getAttribute("aria-describedby")}"]`);
		expect(described?.textContent).toContain("Nothing is for sale yet");
	});
});

test("the Plus page says nothing is for sale, lists the ideas, names no price and no address", async () => {
	await at("/settings/plus", async (host) => {
		const text = host.textContent ?? "";
		expect(text).toContain("Nothing is for sale yet");
		expect(text).toContain("Always free");
		for (const idea of [
			"Sync between your devices",
			"A web dashboard and a weekly report",
			"A longer history",
			"An AI coach",
			"Anonymous comparisons",
			"Content packs",
			"A tutor mode",
		]) {
			expect(text, idea).toContain(idea);
		}
		expect(text).toContain("Official versions for Google Play and iOS");
		expect(text).toContain("A goal, not a promise");
		// No money talk, no sign-up and no address anywhere on the page.
		expect(text).not.toMatch(
			/\$|US\$|R\$|€|\/ ?month|per month|per year|subscribe|sign up|buy now/i,
		);
		expect(host.querySelector("input[type=email]")).toBeNull();
		expect(host.innerHTML).not.toContain("@");
		expect(host.innerHTML).not.toContain("mailto:");
	});
});

test("the interest window builds the email from the ideas you tick, and sends nothing by itself", async () => {
	await at("/settings/plus", async (host, _window, location) => {
		const open = [...host.querySelectorAll("button")].find(
			(b) => b.textContent === "Tell us I'm interested",
		);
		await click(open);
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		expect(dialog.querySelector("h2")?.textContent).toBe("Tell us you're interested");
		const boxes = [...dialog.querySelectorAll("input[type=checkbox]")] as HTMLInputElement[];
		expect(boxes).toHaveLength(7);
		expect(boxes.some((box) => box.checked)).toBe(false);
		// With nothing ticked, the message has no list of ideas.
		const preview = () => dialog.querySelector(".plus-preview")?.textContent ?? "";
		expect(preview()).toContain("KanaType Plus: I'm interested");
		expect(preview()).toContain("I'm interested in KanaType Plus.");
		expect(preview()).not.toContain("Ideas I like:");
		await click(boxes[0]);
		await click(boxes[3]);
		expect(preview()).toContain("Ideas I like:\n- Sync between your devices\n- An AI coach");
		// Nothing has been opened yet.
		expect(location.href).toBe("");
		const write = [...dialog.querySelectorAll("button")].find(
			(b) => b.textContent === "Write the email",
		);
		await click(write);
		expect(location.href.startsWith("mailto:kanatype@")).toBe(true);
		const query = new URLSearchParams(location.href.slice(location.href.indexOf("?") + 1));
		expect(query.get("subject")).toBe("KanaType Plus: I'm interested");
		expect(query.get("body")).toContain("- An AI coach");
		// The address is in the window (for people with no mail app), and only now.
		expect(dialog.textContent).toContain("@");
	});
});

test("the copy buttons put the address and the message on the clipboard", async () => {
	const copied: string[] = [];
	await at(
		"/settings/plus",
		async (host, win, opened) => {
			await click(
				[...host.querySelectorAll("button")].find(
					(b) => b.textContent === "Tell us I'm interested",
				),
			);
			const dialog = host.querySelector("[role=dialog]") as HTMLElement;
			await click([...dialog.querySelectorAll("input[type=checkbox]")][1]);
			const press = (label: string) =>
				click([...dialog.querySelectorAll("button")].find((b) => b.textContent === label));
			await press("Copy address");
			await press("Copy message");
			expect(copied[0]).toMatch(/^kanatype@[a-z]+\.[a-z]+$/);
			expect(copied[1]).toContain("- A web dashboard and a weekly report");
			expect(copied[1]).not.toContain("mailto:");
			// Escape closes the window, and nothing was opened or sent.
			await act(async () => {
				dialog.dispatchEvent(
					new win.KeyboardEvent("keydown", {
						key: "Escape",
						bubbles: true,
					}) as unknown as Event,
				);
			});
			expect(host.querySelector("[role=dialog]")).toBeNull();
			expect(opened.href).toBe("");
		},
		(window) => {
			Object.defineProperty(window.navigator, "clipboard", {
				value: { writeText: async (value: string) => void copied.push(value) },
				configurable: true,
			});
		},
	);
});

test("only Settings and Results put the notice on their page", async () => {
	const glob = new Bun.Glob("src/pages/*.tsx");
	const users: string[] = [];
	for await (const file of glob.scan(".")) {
		if (file.endsWith(".test.tsx")) continue;
		if ((await Bun.file(file).text()).includes("<PlusBanner"))
			users.push(file.replace(/\\/g, "/"));
	}
	expect(users.sort()).toEqual(["src/pages/Results.tsx", "src/pages/Settings.tsx"]);
});
