import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import type { InstallKind, UpdateAdapter } from "@/lib/update/updater";
import SettingsPage from "@/pages/Settings/Settings";
import TablePage from "@/pages/Table/Table";
import { UpdateProvider } from "./UpdateProvider";

const keys = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"IS_REACT_ACT_ENVIRONMENT",
] as const;
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

type Options = { autoCheck?: boolean; checks?: number[]; path?: string; offline?: boolean };

async function renderWith(kind: InstallKind, installs: string[], options: Options = {}) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = keys.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/" });
	const copied: string[] = [];
	Object.defineProperty(window.navigator, "clipboard", {
		configurable: true,
		value: { writeText: async (text: string) => copied.push(text) },
	});
	if (options.autoCheck === false) window.localStorage.setItem("kanatype-auto-update", "off");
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
	const adapter: UpdateAdapter = {
		installKind: async () => kind,
		check: async () => {
			options.checks?.push(1);
			if (options.offline) throw new Error("offline");
			return {
				version: "1.5.0",
				currentVersion: "1.4.0",
				notes: "## New\n\n- **Updates** in the app",
			};
		},
		install: async () => {
			installs.push(kind);
		},
	};
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => {
		root.render(
			<LanguageProvider>
				<MemoryRouter initialEntries={[options.path ?? "/"]}>
					<UpdateProvider adapter={adapter} startupDelay={0}>
						<Routes>
							<Route path="/" element={<p id="practice" />} />
							<Route path="/table" element={<TablePage />} />
							<Route path="/settings" element={<SettingsPage />} />
						</Routes>
					</UpdateProvider>
				</MemoryRouter>
			</LanguageProvider>,
		);
	});
	// The startup check runs from an effect after the first commit.
	await act(async () => {
		await wait(20);
	});
	const button = (name: RegExp) =>
		[...host.querySelectorAll<HTMLButtonElement>("button")].find((b) =>
			name.test(b.textContent ?? ""),
		);
	const cleanup = async () => {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	};
	return { host, button, copied, window, cleanup };
}

test("a new version is announced, shown on the settings page, and installed on request", async () => {
	const installs: string[] = [];
	const ui = await renderWith("nsis", installs);
	try {
		expect(ui.host.querySelector(".update-notice")?.textContent).toContain(
			"KanaType 1.5.0 is available.",
		);
		expect(ui.window.localStorage.getItem("kanatype-update-seen")).toBe("1.5.0");
		await act(async () => ui.button(/See update/)?.click());
		expect(ui.host.querySelector(".settings-list")).not.toBeNull();
		expect(ui.host.querySelector(".update-banner")?.textContent).toContain("New update v1.5.0");
		await act(async () => ui.button(/Check it out/)?.click());
		const card = ui.host.querySelector('[role="dialog"]');
		expect(card?.querySelector("h2")?.textContent).toBe("New update v1.5.0");
		expect(card?.querySelector(".release-notes strong")?.textContent).toBe("Updates");
		expect(installs).toEqual([]);
		await act(async () => ui.button(/Update to v1.5.0/)?.click());
		expect(installs).toEqual(["nsis"]);
	} finally {
		await ui.cleanup();
	}
});

test('"See update" scrolls to the update row, focuses it and marks it once, without repeating', async () => {
	const ui = await renderWith("nsis", []);
	const scrolled: Array<{ text: string; options: unknown }> = [];
	const proto = ui.window.HTMLElement.prototype as unknown as {
		scrollIntoView: (this: HTMLElement, options?: unknown) => void;
	};
	proto.scrollIntoView = function (options) {
		scrolled.push({ text: this.className, options });
	};
	try {
		await act(async () => ui.button(/See update/)?.click());
		const row = ui.host.querySelector<HTMLElement>(".update-banner");
		expect(row).not.toBeNull();
		// It waits for the page to settle (a few frames), then focuses the row and marks it.
		await act(async () => {
			await wait(400);
		});
		expect(scrolled.filter((s) => s.text.includes("update-banner"))).toHaveLength(1);
		expect(scrolled[0].options).toMatchObject({ block: "center" });
		// Compared as a boolean: a failing assertion on a DOM node prints the whole document.
		expect((ui.window.document.activeElement as unknown) === row).toBe(true);
		expect(row?.hasAttribute("data-landed")).toBe(true);
		// The route state is cleared: a re-render does not scroll again.
		await act(async () => {
			await wait(100);
		});
		expect(scrolled.filter((s) => s.text.includes("update-banner"))).toHaveLength(1);
		// The cue is a moment, not a state: it comes off the row again.
		await act(async () => {
			await wait(2300);
		});
		expect(row?.hasAttribute("data-landed")).toBe(false);
	} finally {
		await ui.cleanup();
	}
});

test("Settings opened any other way does not scroll to the update row", async () => {
	const ui = await renderWith("nsis", [], { path: "/settings" });
	let scrolls = 0;
	(ui.window.HTMLElement.prototype as unknown as { scrollIntoView: () => void }).scrollIntoView =
		() => {
			scrolls += 1;
		};
	try {
		await act(async () => {
			await wait(400);
		});
		expect(ui.host.querySelector(".update-banner")).not.toBeNull();
		expect(scrolls).toBe(0);
		expect(ui.host.querySelector(".update-banner")?.hasAttribute("data-landed")).toBe(false);
	} finally {
		await ui.cleanup();
	}
});

test("Nix installs only offer to copy the flake update command", async () => {
	const installs: string[] = [];
	const ui = await renderWith("nix", installs);
	try {
		await act(async () => ui.button(/See update/)?.click());
		await act(async () => ui.button(/Check it out/)?.click());
		expect(ui.button(/Update to/)).toBeUndefined();
		await act(async () => ui.button(/Copy command/)?.click());
		expect(ui.copied).toEqual(["nix flake update kanatype"]);
		expect(ui.host.querySelector(".toast")?.textContent).toContain("then rebuild");
		expect(installs).toEqual([]);
	} finally {
		await ui.cleanup();
	}
});

test("with automatic checks off nothing is checked at start-up, and Check now checks once", async () => {
	const checks: number[] = [];
	const ui = await renderWith("nsis", [], { autoCheck: false, checks, path: "/settings" });
	try {
		expect(checks).toEqual([]);
		expect(ui.host.querySelector('[role="switch"][aria-checked="false"]')).not.toBeNull();
		await act(async () => ui.button(/Check now/)?.click());
		await act(async () => {
			await wait(20);
		});
		expect(checks).toEqual([1]);
		expect(ui.host.querySelector(".update-banner")?.textContent).toContain("New update v1.5.0");
	} finally {
		await ui.cleanup();
	}
});

test("with automatic checks on, the check runs once at start-up", async () => {
	const checks: number[] = [];
	const ui = await renderWith("nsis", [], { checks, path: "/settings" });
	try {
		expect(checks).toEqual([1]);
	} finally {
		await ui.cleanup();
	}
});

test("when the check cannot reach GitHub, Settings says so and never says the app is up to date", async () => {
	const ui = await renderWith("nsis", [], { offline: true, path: "/settings" });
	try {
		await act(async () => {
			await wait(20);
		});
		const text = ui.host.textContent ?? "";
		expect(text).toContain("Couldn't check for updates");
		expect(text).not.toContain("You have the latest version");
		// Nothing pops up at start-up for a failed check.
		expect(ui.host.querySelector(".update-banner")).toBeNull();
	} finally {
		await ui.cleanup();
	}
});

test("the version, the update status, the switch and Check now are one block in Settings", async () => {
	const ui = await renderWith("nsis", [], { autoCheck: false, path: "/settings" });
	try {
		const block = [...ui.host.querySelectorAll("section.setting")].find(
			(section) => section.querySelector("h3")?.textContent === "Version and updates",
		);
		expect(block).toBeDefined();
		expect(block?.textContent).toContain("KanaType ");
		expect(block?.querySelector('[role="switch"]')?.getAttribute("aria-label")).toBe(
			"Update checks",
		);
		expect([...(block?.querySelectorAll("button") ?? [])].map((b) => b.textContent)).toContain(
			"Check now",
		);
		// The first line says what it does and who is contacted; the fine print is behind the (i).
		const info = block?.querySelector("button.info-button") as HTMLButtonElement;
		const panel = block?.querySelector(".info-panel") as HTMLElement;
		expect(info.getAttribute("aria-expanded")).toBe("false");
		expect(info.getAttribute("aria-label")).toBe("More about Version and updates");
		expect(panel.hasAttribute("hidden")).toBe(true);
		expect(block?.querySelector(".setting-description > p")).not.toBeNull();
		expect(block?.querySelector(".setting-description")?.textContent).toContain(
			"by contacting GitHub",
		);
		expect(block?.querySelector(".setting-description")?.textContent).not.toContain(
			"can see your IP address",
		);
		await act(async () => info.click());
		expect(info.getAttribute("aria-expanded")).toBe("true");
		expect(panel.hasAttribute("hidden")).toBe(false);
		expect(panel.textContent).toContain("can see your IP address");
		expect(panel.textContent).toContain("never sent");
		// Nothing is left behind as a separate "Update checks" row.
		expect(
			[...ui.host.querySelectorAll("h3")].filter((h) => h.textContent === "Update checks"),
		).toHaveLength(0);
	} finally {
		await ui.cleanup();
	}
});
