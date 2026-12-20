import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { onBeforeClose } from "@/lib/platform/closeFlush";
import { installFakeTauri } from "@/testing/fakeTauri";
import { useCloseFlush } from "./useCloseFlush";

const CLOSE_REQUESTED = "tauri://close-requested";
const names = ["document", "navigator", "HTMLElement", "Node", "Event", "IS_REACT_ACT_ENVIRONMENT"];

let cleanups: Array<() => void | Promise<void>> = [];
afterEach(async () => {
	for (const cleanup of cleanups.reverse()) await cleanup();
	cleanups = [];
});

function Probe() {
	useCloseFlush();
	return null;
}

const settle = () =>
	act(async () => void (await new Promise((resolve) => setTimeout(resolve, 20))));

/** Mounts the hook with a fake Tauri runtime; `closeRequested()` plays the window manager. */
async function mount(options: { desktop?: boolean } = {}) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = names.map((key) => [key, scope[key]] as const);
	const window = new Window({
		url: "http://localhost/",
		settings: {
			navigator: {
				userAgent:
					options.desktop === false ? "Mozilla/5.0 (Linux; Android 14)" : "Mozilla/5.0",
			},
		},
	});
	Object.assign(globalThis, {
		document: window.document,
		navigator: window.navigator,
		HTMLElement: window.HTMLElement,
		Node: window.Node,
		Event: window.Event,
		IS_REACT_ACT_ENVIRONMENT: true,
	});
	let listenerId = 0;
	const tauri = installFakeTauri(
		{
			"plugin:event|listen": (args) => {
				listenerId = (args as { handler: number }).handler;
				return 77;
			},
		},
		window,
	);
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	await act(async () => root.render(<Probe />));
	await settle();
	let unmounted = false;
	const unmount = async () => {
		if (unmounted) return;
		unmounted = true;
		await act(async () => root.unmount());
	};
	cleanups.push(async () => {
		await unmount();
		tauri.restore();
		window.happyDOM.cancelAsync();
		for (const [key, value] of saved) {
			if (value === undefined) delete scope[key];
			else scope[key] = value;
		}
	});
	return {
		tauri,
		unmount,
		/** The window manager asks to close; resolves when the handler has finished. */
		closeRequested: () =>
			act(async () => {
				tauri.emit(listenerId, { event: CLOSE_REQUESTED, id: 77, payload: null });
				await new Promise((resolve) => setTimeout(resolve, 20));
			}),
	};
}

test("the window is destroyed only after the work registered with onBeforeClose has finished", async () => {
	const { tauri, closeRequested } = await mount();
	expect(tauri.calls.find((call) => call.cmd === "plugin:event|listen")?.args).toMatchObject({
		event: CLOSE_REQUESTED,
	});
	let finish: () => void = () => undefined;
	const writing = new Promise<void>((resolve) => {
		finish = resolve;
	});
	let started = false;
	cleanups.push(
		onBeforeClose(async () => {
			started = true;
			await writing;
		}),
	);
	const closing = closeRequested();
	await new Promise((resolve) => setTimeout(resolve, 10));
	expect(started).toBe(true);
	expect(tauri.commands()).not.toContain("plugin:window|destroy");
	finish();
	await closing;
	await settle();
	expect(tauri.commands()).toContain("plugin:window|destroy");
});

test("a task that fails does not keep the window from closing", async () => {
	const { tauri, closeRequested } = await mount();
	let ran = false;
	cleanups.push(
		onBeforeClose(() => {
			throw new Error("database is gone");
		}),
		onBeforeClose(() => {
			ran = true;
		}),
	);
	await closeRequested();
	expect(ran).toBe(true);
	expect(tauri.commands()).toContain("plugin:window|destroy");
});

test("closing with nothing to flush just closes", async () => {
	const { tauri, closeRequested } = await mount();
	await closeRequested();
	expect(tauri.commands()).toContain("plugin:window|destroy");
});

test("leaving the page stops listening, and a phone or the browser never listens at all", async () => {
	const { tauri, unmount } = await mount();
	expect(tauri.commands()).not.toContain("plugin:event|unlisten");
	await unmount();
	expect(tauri.commands()).toContain("plugin:event|unlisten");

	const phone = await mount({ desktop: false });
	expect(phone.tauri.commands()).not.toContain("plugin:event|listen");
});
