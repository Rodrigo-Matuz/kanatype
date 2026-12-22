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

const groupTitles = (host: HTMLElement) =>
	[...host.querySelectorAll(".settings-group-block > header h2")].map((h) => h.textContent);

test("settings are grouped, and the section list matches the groups", async () => {
	await withSettings(false, async (host) => {
		expect(groupTitles(host)).toEqual([
			"General",
			"Appearance",
			"Practice",
			"Your data",
			"About",
		]);
		const nav = [...host.querySelectorAll(".settings-nav button")].map((b) => b.textContent);
		expect(nav).toEqual(groupTitles(host));
		// Language, start page and theme are together under General.
		const general = host.querySelector("#settings-general");
		expect(
			[...(general?.querySelectorAll(".setting h3") ?? [])].map((h) => h.textContent),
		).toEqual(["Language", "Start page", "Theme", "Motion"]);
		// Every setting row keeps a title and a description wired by aria.
		for (const row of host.querySelectorAll(".setting")) {
			const title = row.getAttribute("aria-labelledby");
			expect(title && host.querySelector(`[id="${title}"]`)).toBeTruthy();
		}
	});
});

test("on a touch screen the Practice group stays, without the keyboard hints", async () => {
	await withSettings(true, async (host) => {
		expect(groupTitles(host)).toEqual([
			"General",
			"Appearance",
			"Practice",
			"Your data",
			"About",
		]);
		const rows = [...host.querySelectorAll("#settings-practice h3")].map((h) => h.textContent);
		expect(rows).toEqual(["Adaptive practice"]);
	});
});

test("the Practice group on a computer has the adaptive row and the keyboard hints", async () => {
	await withSettings(false, async (host) => {
		const rows = [...host.querySelectorAll("#settings-practice h3")].map((h) => h.textContent);
		expect(rows[0]).toBe("Adaptive practice");
		expect(rows).toHaveLength(2);
	});
});

test("the history row keeps its long explanation behind an (i), and the short line stays short", async () => {
	await withSettings(false, async (host) => {
		const row = [...host.querySelectorAll("section.setting")].find(
			(section) => section.querySelector("h3")?.textContent === "Record practice history",
		) as HTMLElement;
		const button = row.querySelector("button.info-button") as HTMLButtonElement;
		expect(button.getAttribute("aria-label")).toBe("More about Record practice history");
		const panel = row.querySelector(".info-panel") as HTMLElement;
		expect(panel.hasAttribute("hidden")).toBe(true);
		expect(panel.textContent).toContain("how long it took");
		const short = row.querySelector(".setting-description") as HTMLElement;
		expect(short.textContent).not.toContain("how long it took");
		expect(short.textContent).toContain("on this device");
		expect(short.textContent).toContain("Off by default");
		// The short part, with the browser note, stays a few short lines.
		expect((short.textContent ?? "").length).toBeLessThan(120);
	});
});

test("the adaptive row is one short line, and what Normal and Aggressive do is behind its (i)", async () => {
	await withSettings(false, async (host) => {
		const row = [...host.querySelectorAll("section.setting")].find(
			(section) => section.querySelector("h3")?.textContent === "Adaptive practice",
		) as HTMLElement;
		const button = row.querySelector("button.info-button") as HTMLButtonElement;
		expect(button.getAttribute("aria-label")).toBe("More about Adaptive practice");
		const panel = row.querySelector(".info-panel") as HTMLElement;
		expect(panel.hasAttribute("hidden")).toBe(true);
		expect(panel.textContent).toContain("Aggressive brings it back almost at once");
		const short = row.querySelector(".setting-description") as HTMLElement;
		expect(short.textContent).not.toContain("Aggressive");
		expect((short.textContent ?? "").length).toBeLessThan(80);
	});
});

test("Appearance stores what is picked for one mode at a time, and reset forgets it", async () => {
	await withSettings(true, async (host, window) => {
		const group = () => host.querySelector("#settings-appearance") as HTMLElement;
		const press = (selector: string, at = 0) =>
			act(async () => group().querySelectorAll<HTMLButtonElement>(selector)[at]?.click());
		const named = (text: string) =>
			act(async () =>
				[...group().querySelectorAll("button")]
					.find((b) => b.textContent === text)
					?.click(),
			);
		const stored = () =>
			JSON.parse(window.localStorage.getItem("kanatype-appearance") ?? "null");
		expect([...group().querySelectorAll(".setting h3")].map((h) => h.textContent)).toEqual([
			"Accent colour",
			"Corners",
			"Background and cards",
		]);
		// The preview's tabs show the practice, cards and text pages.
		const shownPage = () =>
			group().querySelector(".preview-body[data-shown]")?.getAttribute("data-page");
		expect(shownPage()).toBe("practice");
		for (const [label, name] of [
			["Cards", "cards"],
			["Text", "text"],
			["Practice", "practice"],
		]) {
			await named(label);
			expect(shownPage()).toBe(name);
		}
		// Accent, then one mode's background and cards.
		const labels = () => [...group().querySelectorAll(".color-name")].map((b) => b.textContent);
		expect(labels()).toEqual(["Choose colour", "Background", "Cards"]);
		await press(".color-trigger");
		await press('button[aria-label="Choose colour: #1d4ed8"]');
		expect(stored()).toEqual({ accent: "#1d4ed8" });
		await press(".color-trigger", 2);
		await press('button[aria-label="Cards: #ffffff"]');
		expect(stored().light).toEqual({ card: "#ffffff" });
		await named("Dark mode");
		await press(".color-trigger", 1);
		await press('button[aria-label="Background: #141826"]');
		expect(stored().dark).toEqual({ background: "#141826" });
		expect(stored().light).toEqual({ card: "#ffffff" });
		const corners = group().querySelector("select") as HTMLSelectElement;
		await act(async () => {
			corners.value = "round";
			corners.dispatchEvent(new Event("change", { bubbles: true }));
		});
		expect(stored().corners).toBe("round");
		await press(".appearance-reset button");
		expect(window.localStorage.getItem("kanatype-appearance")).toBeNull();
	});
});
