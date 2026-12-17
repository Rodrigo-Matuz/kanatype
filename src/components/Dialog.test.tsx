import { expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import Dialog from "./Dialog";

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

async function withDialog(
	props: { closeLabel?: string },
	body: React.ReactNode,
	check: (host: HTMLElement, closed: () => number) => Promise<void>,
) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = browserGlobals.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/" });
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
	let closes = 0;
	try {
		await act(async () => {
			root.render(
				<LanguageProvider initialLanguage="en">
					<Dialog
						title="A window"
						onClose={() => {
							closes += 1;
						}}
						{...props}
					>
						{body}
					</Dialog>
				</LanguageProvider>,
			);
		});
		await check(host, () => closes);
	} finally {
		await act(async () => root.unmount());
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	}
}

test("every window has the corner button, named Close, and it closes the window", async () => {
	await withDialog({}, <button type="button">Done</button>, async (host, closed) => {
		const x = host.querySelector<HTMLButtonElement>(".dialog-close");
		expect(x).not.toBeNull();
		expect(x?.getAttribute("aria-label")).toBe("Close");
		expect(x?.querySelector("svg")).not.toBeNull();
		await act(async () => x?.click());
		expect(closed()).toBe(1);
	});
});

test("a window whose Escape means no names the corner button for what it does", async () => {
	await withDialog(
		{ closeLabel: "Decline" },
		<button type="button">Allow</button>,
		async (host) => {
			expect(host.querySelector(".dialog-close")?.getAttribute("aria-label")).toBe("Decline");
		},
	);
});

test("focus goes to the first field or button of the window, never to the corner button", async () => {
	await withDialog({}, <button type="button">Done</button>, async (host) => {
		const focused = globalThis.document.activeElement as HTMLElement | null;
		expect(focused?.textContent).toBe("Done");
		expect(host.querySelector(".dialog-close") === (focused as unknown)).toBe(false);
	});
	await withDialog({}, <input aria-label="Name" />, async () => {
		expect((globalThis.document.activeElement as HTMLElement | null)?.tagName).toBe("INPUT");
	});
});
