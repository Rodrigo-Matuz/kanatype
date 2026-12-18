import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { Setting, SettingSwitch } from "./parts";

const names = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"Node",
	"Event",
	"KeyboardEvent",
	"IS_REACT_ACT_ENVIRONMENT",
] as const;

async function withRows(
	rows: React.ReactNode,
	check: (host: HTMLElement, window: Window) => Promise<void>,
) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = names.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/" });
	Object.assign(globalThis, {
		window,
		document: window.document,
		navigator: window.navigator,
		localStorage: window.localStorage,
		HTMLElement: window.HTMLElement,
		Node: window.Node,
		Event: window.Event,
		KeyboardEvent: window.KeyboardEvent,
		IS_REACT_ACT_ENVIRONMENT: true,
	});
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	try {
		await act(async () => {
			root.render(<LanguageProvider initialLanguage="en">{rows}</LanguageProvider>);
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

const row = (extra: { info?: React.ReactNode; title?: string }) => (
	<Setting
		title={extra.title ?? "Streak"}
		description={<p>Short line.</p>}
		info={extra.info}
		titleId="t"
		descriptionId="d"
	>
		<button type="button" aria-describedby="d">
			Control
		</button>
	</Setting>
);

test("a setting with no info has no (i) but keeps the slot, so titles line up", async () => {
	await withRows(row({}), async (host) => {
		expect(host.querySelector("button.info-button")).toBeNull();
		expect(host.querySelector(".info-panel")).toBeNull();
		expect(host.querySelector(".setting-info-slot")).not.toBeNull();
	});
});

test("the (i) opens and closes the long explanation, and says which setting it is about", async () => {
	await withRows(row({ info: <p>The long part.</p> }), async (host) => {
		const button = host.querySelector("button.info-button") as HTMLButtonElement;
		const panel = host.querySelector(".info-panel") as HTMLElement;
		expect(button.getAttribute("aria-label")).toBe("More about Streak");
		expect(button.getAttribute("aria-expanded")).toBe("false");
		expect(button.getAttribute("aria-controls")).toBe(panel.id);
		expect(button.querySelector("svg")?.getAttribute("aria-hidden")).toBe("true");
		// Closed means hidden from everyone, not only out of sight.
		expect(panel.hasAttribute("hidden")).toBe(true);
		await act(async () => button.click());
		expect(button.getAttribute("aria-expanded")).toBe("true");
		expect(panel.hasAttribute("hidden")).toBe(false);
		expect(panel.textContent).toBe("The long part.");
		await act(async () => button.click());
		expect(button.getAttribute("aria-expanded")).toBe("false");
		expect(panel.hasAttribute("hidden")).toBe(true);
	});
});

test("the control is described by the short line only, never by the long one", async () => {
	await withRows(row({ info: <p>The long part.</p> }), async (host) => {
		const control = host.querySelector(".setting-control button") as HTMLElement;
		const described = host.querySelector(`#${control.getAttribute("aria-describedby")}`);
		expect(described?.textContent).toBe("Short line.");
		expect(described?.contains(host.querySelector(".info-panel"))).toBe(false);
	});
});

test("Escape on the (i) closes an open panel and keeps the focus there", async () => {
	await withRows(row({ info: <p>The long part.</p> }), async (host, window) => {
		const button = host.querySelector("button.info-button") as HTMLButtonElement;
		const panel = host.querySelector(".info-panel") as HTMLElement;
		await act(async () => button.click());
		button.focus();
		await act(async () => {
			button.dispatchEvent(
				new window.KeyboardEvent("keydown", {
					key: "Escape",
					bubbles: true,
				}) as unknown as Event,
			);
		});
		expect(button.getAttribute("aria-expanded")).toBe("false");
		expect(panel.hasAttribute("hidden")).toBe(true);
		expect(globalThis.document.activeElement === (button as unknown)).toBe(true);
	});
});

test("two rows open independently", async () => {
	await withRows(
		<>
			{row({ info: <p>One.</p>, title: "One" })}
			{row({ info: <p>Two.</p>, title: "Two" })}
		</>,
		async (host) => {
			const buttons = [...host.querySelectorAll<HTMLButtonElement>("button.info-button")];
			await act(async () => buttons[0].click());
			await act(async () => buttons[1].click());
			expect(buttons.map((b) => b.getAttribute("aria-expanded"))).toEqual(["true", "true"]);
		},
	);
});

test("a switch is named by its row's title, or by a label when the row has no title element", async () => {
	await withRows(
		<>
			<h3 id="t">Hints</h3>
			<p id="d">Shows hints.</p>
			<SettingSwitch
				checked={true}
				onChange={() => undefined}
				titleId="t"
				descriptionId="d"
			/>
			<SettingSwitch
				checked={false}
				onChange={() => undefined}
				label="Check"
				descriptionId="d"
			/>
		</>,
		async (host) => {
			const [titled, labelled] = [...host.querySelectorAll("[role=switch]")];
			expect(titled?.getAttribute("aria-labelledby")).toBe("t");
			expect(titled?.hasAttribute("aria-label")).toBe(false);
			expect(titled?.getAttribute("aria-checked")).toBe("true");
			expect(labelled?.getAttribute("aria-label")).toBe("Check");
			expect(labelled?.hasAttribute("aria-labelledby")).toBe(false);
			expect(labelled?.getAttribute("aria-describedby")).toBe("d");
			expect(labelled?.getAttribute("aria-checked")).toBe("false");
			expect(labelled?.textContent).toBe("Off");
		},
	);
});

test("clicking a switch hands the opposite value to onChange", async () => {
	const seen: boolean[] = [];
	await withRows(
		<SettingSwitch
			checked={false}
			onChange={(on) => seen.push(on)}
			label="Check"
			descriptionId="d"
		/>,
		async (host) => {
			await act(async () => (host.querySelector("[role=switch]") as HTMLElement).click());
			expect(seen).toEqual([true]);
		},
	);
});
