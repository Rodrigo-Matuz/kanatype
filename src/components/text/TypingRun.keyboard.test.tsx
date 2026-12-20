import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { keyboardOpen } from "@/lib/platform/keyboardViewport";
import TypingRun from "./TypingRun";

const keys = [
	"window",
	"document",
	"navigator",
	"localStorage",
	"HTMLElement",
	"HTMLTextAreaElement",
	"Node",
	"Event",
	"matchMedia",
	"visualViewport",
	"screen",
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

test("a keyboard is up when what is visible is clearly shorter than the screen", () => {
	expect(keyboardOpen(800, 800)).toBe(false);
	// The status and navigation bars take about a tenth: still no keyboard.
	expect(keyboardOpen(720, 800)).toBe(false);
	expect(keyboardOpen(440, 800)).toBe(true);
	// Landscape: a keyboard leaves under half of an already short screen.
	expect(keyboardOpen(170, 360)).toBe(true);
	expect(keyboardOpen(0, 800)).toBe(false);
	expect(keyboardOpen(440, 0)).toBe(false);
});

/** A visual viewport the test can shrink, the way an on-screen keyboard does. */
function fakeViewport(height: number) {
	const listeners = new Set<() => void>();
	return {
		height,
		offsetTop: 0,
		addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
		removeEventListener: (_type: string, listener: () => void) => listeners.delete(listener),
		resizeTo(next: number) {
			this.height = next;
			for (const listener of [...listeners]) listener();
		},
	};
}

async function mount(options: { touch: boolean; onBack?: () => void }) {
	const window = new Window({ url: "http://localhost/#/text" });
	const viewport = fakeViewport(800);
	Object.assign(globalThis, {
		window,
		document: window.document,
		navigator: window.navigator,
		localStorage: window.localStorage,
		HTMLElement: window.HTMLElement,
		HTMLTextAreaElement: window.HTMLTextAreaElement,
		Node: window.Node,
		Event: window.Event,
		matchMedia: () => ({ matches: options.touch }),
		visualViewport: viewport,
		screen: { height: 800 },
		IS_REACT_ACT_ENVIRONMENT: true,
	});
	const { createRoot } = await import("react-dom/client");
	const host = window.document.createElement("div");
	window.document.body.append(host);
	const root = createRoot(host as unknown as Element);
	await act(async () => {
		root.render(
			<LanguageProvider initialLanguage="en">
				<TypingRun
					passage="ねこがいます。"
					onFinish={() => {}}
					onRestart={() => {}}
					onBack={options.onBack}
				/>
			</LanguageProvider>,
		);
	});
	return {
		host: host as unknown as HTMLElement,
		viewport,
		done: async () => {
			await act(async () => root.unmount());
			window.happyDOM.cancelAsync();
		},
	};
}

test("phone with the keyboard up: the run fills the visible area, with a way back", async () => {
	let left = 0;
	const { host, viewport, done } = await mount({
		touch: true,
		onBack: () => {
			left += 1;
		},
	});
	const run = host.querySelector(".text-run") as HTMLElement;
	expect(run.className).not.toContain("is-keyboard");
	expect(host.querySelector(".text-run-top")).toBeNull();

	await act(async () => viewport.resizeTo(440));
	expect(run.className).toContain("is-keyboard");
	expect(run.style.getPropertyValue("--vv-h")).toBe("440px");
	expect(run.style.getPropertyValue("--vv-top")).toBe("0px");
	// The passage and the field are both still there, plus a back button and the progress.
	expect(host.querySelector(".text-target")).toBeTruthy();
	expect(host.querySelector("textarea.text-field")).toBeTruthy();
	expect(host.querySelector(".text-run-top .text-run-stats")?.textContent).toContain("0 of 7");
	// The progress shows once, not in two places.
	expect(host.querySelectorAll(".text-run-stats").length).toBe(1);
	const back = host.querySelector(".text-run-top button") as HTMLButtonElement;
	expect(back.getAttribute("aria-label")).toBe("Back to my texts");
	await act(async () => back.click());
	expect(left).toBe(1);

	// The keyboard goes away: the page is as before.
	await act(async () => viewport.resizeTo(800));
	expect(run.className).not.toContain("is-keyboard");
	expect(host.querySelector(".text-run-top")).toBeNull();
	expect(host.querySelectorAll(".text-run-stats").length).toBe(1);
	await done();
});

test("a computer is never rearranged, even in a short window", async () => {
	const { host, viewport, done } = await mount({ touch: false });
	await act(async () => viewport.resizeTo(300));
	expect((host.querySelector(".text-run") as HTMLElement).className).not.toContain("is-keyboard");
	expect(host.querySelector(".text-run-top")).toBeNull();
	await done();
});
