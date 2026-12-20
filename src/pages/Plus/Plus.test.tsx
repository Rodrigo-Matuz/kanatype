import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter } from "react-router-dom";
import App from "@/app/App";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import packageJson from "../../../package.json";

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
		expect(boxes).toHaveLength(8);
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
	const glob = new Bun.Glob("src/pages/**/*.tsx");
	const users: string[] = [];
	for await (const file of glob.scan(".")) {
		if (file.endsWith(".test.tsx")) continue;
		if ((await Bun.file(file).text()).includes("<PlusBanner"))
			users.push(file.replace(/\\/g, "/"));
	}
	expect(users.sort()).toEqual([
		"src/pages/Results/Results.tsx",
		"src/pages/Settings/Settings.tsx",
	]);
});

/** Types into a field the way a person does, so React's onChange sees it. */
async function typeInto(window: Window, field: Element | null, value: string) {
	const input = field as HTMLInputElement | HTMLTextAreaElement;
	const proto =
		input instanceof window.HTMLTextAreaElement
			? window.HTMLTextAreaElement
			: window.HTMLInputElement;
	await act(async () => {
		Object.getOwnPropertyDescriptor(proto.prototype, "value")?.set?.call(input, value);
		input.dispatchEvent(new window.Event("input", { bubbles: true }) as unknown as Event);
	});
}

const aboutButton = (host: HTMLElement, label: string) =>
	[...host.querySelectorAll("button")].find((b) => b.textContent === label);

test("Contact me is in Settings in every build, and opens an email you can read first", async () => {
	for (const distribution of ["direct", "play", "appstore"]) {
		process.env.VITE_DISTRIBUTION = distribution;
		await at("/settings", async (host, window, location) => {
			expect(host.textContent).toContain("Contact me");
			await click(aboutButton(host, "Write an email"));
			const dialog = host.querySelector("[role=dialog]") as HTMLElement;
			expect(dialog.querySelector("h2")?.textContent).toBe("Write to me");
			const preview = () => dialog.querySelector(".plus-preview")?.textContent ?? "";
			expect(preview()).toContain("KanaType: a question");
			expect(preview()).toContain("(Write your message here.)");
			// Nothing about the app is added unless it is asked for.
			expect(preview()).not.toContain("Version:");
			await typeInto(window, dialog.querySelector("textarea"), "How do I export my cards?");
			expect(preview()).toContain("How do I export my cards?");
			expect(preview()).not.toContain("(Write your message here.)");
			expect(location.href).toBe("");
			await click(aboutButton(dialog, "Write the email"));
			expect(location.href.startsWith("mailto:kanatype@")).toBe(true);
			const query = new URLSearchParams(location.href.slice(location.href.indexOf("?") + 1));
			expect(query.get("subject")).toBe("KanaType: a question");
			expect(query.get("body")).toContain("How do I export my cards?");
		});
	}
});

test("a problem adds the version and system by default, and the box can be cleared", async () => {
	await at("/settings", async (host) => {
		await click(aboutButton(host, "Write an email"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		const preview = () => dialog.querySelector(".plus-preview")?.textContent ?? "";
		const radio = (label: string) =>
			[...dialog.querySelectorAll("label")]
				.find((l) => l.textContent === label)
				?.querySelector("input");
		await click(radio("A problem"));
		expect(preview()).toContain("KanaType: a problem");
		expect(preview()).toContain(`Version: ${packageJson.version}`);
		expect(preview()).toContain("System:");
		const box = dialog.querySelector<HTMLInputElement>("input[type=checkbox]");
		await click(box);
		expect(preview()).not.toContain("Version:");
	});
});

test("asking for a language: from the Language setting, with the language and an offer to help", async () => {
	await at("/settings", async (host, window) => {
		await click(aboutButton(host, "Don't see your language? Ask for it"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		const preview = () => dialog.querySelector(".plus-preview")?.textContent ?? "";
		expect(preview()).toContain("KanaType: my language");
		expect(preview()).toContain("Language: (write it here)");
		await typeInto(window, dialog.querySelector("input[type=text]"), "Español");
		const help = [...dialog.querySelectorAll("label")].find(
			(l) => l.textContent === "I could help translate it",
		);
		await click(help?.querySelector("input"));
		expect(preview()).toContain("Language: Español\nI could help translate it.");
	});
});

test("the Plus idea 'KanaType in my language' asks which language, and nothing about paying", async () => {
	await at("/settings/plus", async (host, window) => {
		expect(host.textContent).toContain("KanaType in my language");
		expect(host.textContent).not.toContain("would pay");
		await click(aboutButton(host, "Tell us I'm interested"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		expect(dialog.querySelector("input[type=text]")).toBeNull();
		const boxes = [...dialog.querySelectorAll("input[type=checkbox]")];
		await click(boxes[boxes.length - 1]);
		await typeInto(window, dialog.querySelector("input[type=text]"), "Español");
		// The language field is all there is: no "would pay" box, and the email does not mention it.
		expect(dialog.textContent).not.toContain("would pay");
		expect(dialog.querySelectorAll("input[type=checkbox]")).toHaveLength(boxes.length);
		const preview = dialog.querySelector(".plus-preview")?.textContent ?? "";
		expect(preview).toContain("- KanaType in my language: Español");
		expect(preview).not.toContain("pay");
	});
});

test("the interest window has a close button, and a tap outside closes it too", async () => {
	await at("/settings/plus", async (host, window) => {
		await click(aboutButton(host, "Tell us I'm interested"));
		const dialog = host.querySelector("[role=dialog]") as HTMLElement;
		const close = dialog.querySelector<HTMLButtonElement>(".dialog-close");
		expect(close?.getAttribute("aria-label")).toBe("Close");
		await click(close);
		expect(host.querySelector("[role=dialog]")).toBeNull();
		await click(aboutButton(host, "Tell us I'm interested"));
		const backdrop = host.querySelector(".dialog-backdrop") as HTMLElement;
		await act(async () => {
			backdrop.dispatchEvent(
				new window.Event("pointerdown", { bubbles: true }) as unknown as Event,
			);
		});
		expect(host.querySelector("[role=dialog]")).toBeNull();
	});
});

test("Contact me has the close button too", async () => {
	await at("/settings", async (host) => {
		await click(aboutButton(host, "Write an email"));
		const close = host.querySelector<HTMLButtonElement>("[role=dialog] .dialog-close");
		expect(close).toBeTruthy();
		await click(close);
		expect(host.querySelector("[role=dialog]")).toBeNull();
	});
});
