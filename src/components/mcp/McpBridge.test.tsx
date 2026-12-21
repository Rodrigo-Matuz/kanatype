import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { setMcpProblem } from "@/lib/mcp/status";
import { useMcpSwitch } from "./McpBridge";
import McpSettings from "./McpSettings";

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

afterEach(() => setMcpProblem(null));

type Connect = (enabled: boolean) => Promise<string | null>;

/** The settings page with the switch wired to `connect` (a component of its own, as the hook needs one). */
function Page({ connect }: { connect: Connect }) {
	useMcpSwitch(connect);
	return (
		<McpSettings
			notify={() => undefined}
			loadProgram={async () => null}
			writeGuide={async () => null}
		/>
	);
}

/** Settings with the switch wired to `connect`, the way the app wires it to the desktop app. */
async function withSwitch(
	connect: Connect,
	check: (host: HTMLElement, window: Window) => Promise<void>,
) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = keys.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/settings" });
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
	});
	const { createRoot } = await import("react-dom/client");
	const host = globalThis.document.createElement("div");
	globalThis.document.body.append(host);
	const root = createRoot(host);
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<Page connect={connect} />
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

const switchOf = (host: HTMLElement) => host.querySelector("[role=switch]") as HTMLElement;
const click = (el: Element) => act(async () => (el as HTMLElement).click());

test("when the connection cannot be opened, the switch goes back off and Settings says why", async () => {
	const calls: boolean[] = [];
	const connect: Connect = async (enabled) => {
		calls.push(enabled);
		return enabled ? "AI assistants cannot listen: the name is taken" : null;
	};
	await withSwitch(connect, async (host, window) => {
		expect(calls).toEqual([false]);
		await click(switchOf(host));
		// It was switched on, refused, and is off again: nothing is left stored.
		expect(switchOf(host).getAttribute("aria-checked")).toBe("false");
		expect(window.localStorage.getItem("kanatype-mcp")).toBeNull();
		expect(window.localStorage.getItem("kanatype-mcp-always-allow")).toBeNull();
		expect(calls).toEqual([false, true, false]);
		const message = host.querySelector(".setting-problem");
		expect(message?.textContent).toBe(
			"Could not switch on. AI assistants cannot listen: the name is taken",
		);
		// It is read out when it appears, and is not a button or a dialog.
		expect(message?.tagName).toBe("OUTPUT");
	});
});

test("a switch that works stays on and shows no problem; trying again clears an old one", async () => {
	let fail = true;
	const connect: Connect = async (enabled) => (enabled && fail ? "taken" : null);
	await withSwitch(connect, async (host, window) => {
		await click(switchOf(host));
		expect(host.querySelector(".setting-problem")).not.toBeNull();
		fail = false;
		await click(switchOf(host));
		expect(switchOf(host).getAttribute("aria-checked")).toBe("true");
		expect(window.localStorage.getItem("kanatype-mcp")).toBe("on");
		expect(host.querySelector(".setting-problem")).toBeNull();
	});
});
