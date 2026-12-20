import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { curriculumKanji } from "@/data/practice-pool";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import type { JapaneseItem } from "@/types";
import Input from "./Input";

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
const person = curriculumKanji.find((item) => item.kanji === "人");
if (!person) throw new Error("Missing 人");
const item: JapaneseItem = person;

type Setup = { hints?: "off"; touch?: boolean };

async function render(setup: Setup = {}) {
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
		matchMedia: () => ({ matches: setup.touch === true }),
	});
	if (setup.hints) window.localStorage.setItem("kanatype-keyboard-hints", setup.hints);
	const calls = { hint: 0, skip: 0, correct: 0, wrong: [] as string[] };
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => {
		root.render(
			<LanguageProvider>
				<Input
					questionKey="q1"
					currentItem={item}
					onCorrect={() => calls.correct++}
					onWrong={(answer) => calls.wrong.push(answer)}
					onSkip={() => calls.skip++}
					onHint={() => calls.hint++}
				/>
			</LanguageProvider>,
		);
	});
	const input = host.querySelector("input");
	if (!input) throw new Error("Missing answer field");
	const press = async (type: "keydown" | "keyup", init: Record<string, unknown>) => {
		const event = new window.KeyboardEvent(type, {
			bubbles: true,
			cancelable: true,
			...init,
		} as never);
		await act(async () => {
			input.dispatchEvent(event as unknown as Event);
		});
		return event;
	};
	const feedback = () => host.querySelector("#answer-feedback")?.textContent;
	const cleanup = async () => {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	};
	return { host, input, press, feedback, calls, window, cleanup };
}

test("holding Tab shows the hint, keeps focus and releasing hides it", async () => {
	const ui = await render();
	try {
		expect(ui.window.document.activeElement as unknown).toBe(ui.input);
		const down = await ui.press("keydown", { key: "Tab" });
		expect(down.defaultPrevented).toBe(true);
		expect(ui.feedback()).toContain("person");
		expect(ui.window.document.activeElement as unknown).toBe(ui.input);
		await ui.press("keydown", { key: "Tab", repeat: true });
		await ui.press("keyup", { key: "Tab" });
		expect(ui.feedback()).not.toContain("person");
		expect(ui.window.document.activeElement as unknown).toBe(ui.input);
		// Peeking counts as one hint for the question, however often Tab is pressed.
		await ui.press("keydown", { key: "Tab" });
		await ui.press("keyup", { key: "Tab" });
		expect(ui.calls.hint).toBe(1);
	} finally {
		await ui.cleanup();
	}
});

test("Shift+Tab, Ctrl+Tab and IME composition leave Tab alone", async () => {
	const ui = await render();
	try {
		for (const init of [
			{ shiftKey: true },
			{ ctrlKey: true },
			{ altKey: true },
			{ isComposing: true },
		]) {
			const event = await ui.press("keydown", { key: "Tab", ...init });
			expect(event.defaultPrevented).toBe(false);
		}
		expect(ui.calls.hint).toBe(0);
		expect(ui.feedback()).not.toContain("person");
	} finally {
		await ui.cleanup();
	}
});

test("Shift+Enter skips without submitting; Enter alone does not skip", async () => {
	const ui = await render();
	try {
		const skip = await ui.press("keydown", { key: "Enter", shiftKey: true });
		expect(skip.defaultPrevented).toBe(true);
		expect(ui.calls.skip).toBe(1);
		await ui.press("keydown", { key: "Enter" });
		expect(ui.calls.skip).toBe(1);
	} finally {
		await ui.cleanup();
	}
});

test("losing focus while Tab is held hides the hint", async () => {
	const ui = await render();
	try {
		await ui.press("keydown", { key: "Tab" });
		expect(ui.feedback()).toContain("person");
		await act(async () => {
			ui.input.dispatchEvent(new ui.window.Event("blur") as unknown as Event);
		});
		expect(ui.feedback()).not.toContain("person");
	} finally {
		await ui.cleanup();
	}
});

test("the shortcut explanation is shown for keyboard users", async () => {
	const ui = await render();
	try {
		expect(ui.host.querySelector(".answer-shortcuts")?.textContent).toBe(
			"Hold Tab to peek at the hint · Shift+Enter to skip",
		);
	} finally {
		await ui.cleanup();
	}
});

test("the shortcut explanation is hidden on touch screens and when keyboard hints are off", async () => {
	for (const setup of [{ touch: true }, { hints: "off" as const }]) {
		const ui = await render(setup);
		try {
			expect(ui.host.querySelector(".answer-shortcuts")).toBeNull();
			expect(ui.host.querySelector(".answer-area")?.getAttribute("data-hints")).toBe("off");
		} finally {
			await ui.cleanup();
		}
	}
});

test("hiding the hints does not turn the shortcuts off", async () => {
	const ui = await render({ hints: "off" });
	try {
		await ui.press("keydown", { key: "Tab" });
		expect(ui.feedback()).toContain("person");
		await ui.press("keyup", { key: "Tab" });
		const skip = await ui.press("keydown", { key: "Enter", shiftKey: true });
		expect(skip.defaultPrevented).toBe(true);
		expect(ui.calls.skip).toBe(1);
	} finally {
		await ui.cleanup();
	}
});
