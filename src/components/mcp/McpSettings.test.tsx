import { afterEach, expect, test } from "bun:test";
import { Window } from "happy-dom";
import { act } from "react";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { clearLog, recordCall } from "@/lib/mcp/log";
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

afterEach(clearLog);

async function withSettings(
	program: string | null,
	check: (
		host: HTMLElement,
		window: Window,
		notes: string[],
		copied: string[],
		written: string[],
	) => Promise<void>,
	guide: string | null = "C:\\Data\\kanatype-assistants.md",
) {
	const scope = globalThis as unknown as Record<string, unknown>;
	const saved = keys.map((key) => [key, scope[key]] as const);
	const window = new Window({ url: "http://localhost/#/settings" });
	const copied: string[] = [];
	Object.defineProperty(window.navigator, "clipboard", {
		value: { writeText: async (text: string) => void copied.push(text) },
		configurable: true,
	});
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
	const notes: string[] = [];
	const load = async () => program;
	const written: string[] = [];
	const writeGuide = async (text: string) => {
		written.push(text);
		return guide;
	};
	try {
		await act(async () => {
			root.render(
				<LanguageProvider>
					<McpSettings
						notify={(message) => void notes.push(message)}
						loadProgram={load}
						writeGuide={writeGuide}
					/>
				</LanguageProvider>,
			);
		});
		await check(host, window, notes, copied, written);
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
const row = (host: HTMLElement, title: string) =>
	[...host.querySelectorAll(".setting")].find(
		(r) => r.querySelector("h3")?.textContent === title,
	) as HTMLElement;
const sw = (host: HTMLElement, title: string) =>
	row(host, title)?.querySelector("[role=switch]") as HTMLElement;
const pick = (host: HTMLElement, value: string) =>
	act(async () => {
		const select = host.querySelector(".mcp-client select") as HTMLSelectElement;
		select.value = value;
		select.dispatchEvent(new globalThis.window.Event("change", { bubbles: true }));
	});
const codeBlocks = (host: HTMLElement) =>
	[...host.querySelectorAll(".mcp-code")].map((el) => el.textContent ?? "");
/** The code blocks of the "Set up manually" fold, not the message for the assistant. */
const manualBlocks = (host: HTMLElement) =>
	[...host.querySelectorAll("details .mcp-code")].map((el) => el.textContent ?? "");
const titles = (host: HTMLElement) =>
	[...host.querySelectorAll(".setting h3")].map((h) => h.textContent);

test("it starts off: one switch, nothing else, and nothing stored", async () => {
	await withSettings("C:\\KanaType\\kanatype.exe", async (host, window) => {
		expect(host.querySelector("h2")?.textContent).toBe("AI assistants");
		expect(titles(host)).toEqual(["Let AI assistants connect"]);
		expect(sw(host, "Let AI assistants connect").getAttribute("aria-checked")).toBe("false");
		expect(window.localStorage.getItem("kanatype-mcp")).toBeNull();
		expect(host.querySelector(".mcp-code")).toBeNull();
	});
});

test("switching on shows Always allow (off), how to connect and the log, and stores the choice", async () => {
	await withSettings("C:\\KanaType\\kanatype.exe", async (host, window) => {
		await click(sw(host, "Let AI assistants connect"));
		expect(window.localStorage.getItem("kanatype-mcp")).toBe("on");
		expect(titles(host)).toEqual([
			"Let AI assistants connect",
			"Always allow changes",
			"Connect an assistant",
		]);
		// The rest is folded away until asked for.
		const folds = [...host.querySelectorAll("details.disclosure")];
		expect(folds.map((d) => d.querySelector("summary")?.textContent)).toEqual([
			"Set up manually",
			"Recent activity",
			"What assistants can and cannot do",
		]);
		expect(folds.every((d) => !d.hasAttribute("open"))).toBe(true);
		expect(sw(host, "Always allow changes").getAttribute("aria-checked")).toBe("false");
		// The message that has the assistant read the guide comes first, outside any fold; the manual
		// steps show one assistant's at a time.
		expect(codeBlocks(host)[0]).toBe(
			"Set up KanaType as an MCP server for me, following C:\\Data\\kanatype-assistants.md",
		);
		expect(host.querySelector(".mcp-snippet")?.closest("details")).toBeNull();
		expect(host.textContent).toContain("No requests yet.");
		// Every row keeps a title and a description wired by aria, like the rest of Settings.
		for (const r of host.querySelectorAll(".setting")) {
			const title = r.getAttribute("aria-labelledby");
			expect(title && host.querySelector(`[id="${title}"]`)).toBeTruthy();
		}
		for (const s of host.querySelectorAll("[role=switch]")) {
			expect(
				s.getAttribute("aria-describedby") &&
					host.querySelector(`[id="${s.getAttribute("aria-describedby")}"]`),
			).toBeTruthy();
		}
	});
});

test("Always allow is its own choice, and switching the whole thing off withdraws it", async () => {
	await withSettings("/usr/bin/kanatype", async (host, window) => {
		await click(sw(host, "Let AI assistants connect"));
		await click(sw(host, "Always allow changes"));
		expect(window.localStorage.getItem("kanatype-mcp-always-allow")).toBe("on");
		expect(row(host, "Always allow changes").textContent).toContain("cannot be brought back");
		await click(sw(host, "Let AI assistants connect"));
		expect(titles(host)).toEqual(["Let AI assistants connect"]);
		expect(window.localStorage.getItem("kanatype-mcp")).toBeNull();
		expect(window.localStorage.getItem("kanatype-mcp-always-allow")).toBeNull();
		// Switched on again later, it asks first, as it did the first time.
		await click(sw(host, "Let AI assistants connect"));
		expect(sw(host, "Always allow changes").getAttribute("aria-checked")).toBe("false");
	});
});

test("an assistant is picked from a list, and each one gets its own instructions", async () => {
	await withSettings("C:\\KanaType\\kanatype.exe", async (host) => {
		await click(sw(host, "Let AI assistants connect"));
		const select = host.querySelector(".mcp-client select") as HTMLSelectElement;
		expect([...select.options].map((o) => o.textContent)).toEqual([
			"Claude Desktop",
			"Claude Code",
			"Cursor",
			"VS Code (GitHub Copilot)",
			"Codex CLI",
			"Gemini CLI",
			"Another assistant",
		]);
		expect(host.querySelector(".mcp-client label")?.textContent).toBe("Assistant");
		expect(select.value).toBe("claude-desktop");
		expect(host.textContent).toContain("Settings, Developer, Edit Config");
		await pick(host, "claude-code");
		expect(manualBlocks(host)).toEqual([
			'claude mcp add --scope user kanatype -- "C:\\KanaType\\kanatype.exe" --mcp',
		]);
		expect(host.textContent).toContain("Run this once in a terminal");
		await pick(host, "vscode");
		expect(Object.keys(JSON.parse(manualBlocks(host)[0]))).toEqual(["servers"]);
		await pick(host, "codex");
		expect(manualBlocks(host)).toEqual([
			'codex mcp add kanatype -- "C:\\KanaType\\kanatype.exe" --mcp',
			'[mcp_servers.kanatype]\ncommand = "C:\\\\KanaType\\\\kanatype.exe"\nargs = ["--mcp"]',
		]);
		await pick(host, "other");
		expect(manualBlocks(host).slice(0, 2)).toEqual(["C:\\KanaType\\kanatype.exe", "--mcp"]);
		expect(host.textContent).toContain("Command to run");
	});
});

test("asking the assistant writes a guide with the real command, and the message is short and points at it", async () => {
	await withSettings(
		"C:\\KanaType\\kanatype.exe",
		async (host, _window, notes, copied, written) => {
			await click(sw(host, "Let AI assistants connect"));
			// One guide, written once the section is shown, holding the program and no key.
			expect(written).toHaveLength(1);
			expect(written[0]).toContain("C:\\KanaType\\kanatype.exe");
			expect(written[0]).toContain("--mcp");
			expect(written[0]).not.toMatch(/token/i);
			const message = codeBlocks(host)[0];
			expect(message.length).toBeLessThan(120);
			expect(message).not.toContain("kanatype.exe");
			expect(host.querySelector(".mcp-snippet button")?.textContent).toBe("Copy message");
			await click(host.querySelector(".mcp-snippet button"));
			expect(copied).toEqual([message]);
			expect(notes).toEqual(["Copied"]);
			// Choosing another assistant does not write it again, and the guide is not shown.
			await pick(host, "cursor");
			expect(written).toHaveLength(1);
		},
	);
});

test("if the guide cannot be written, it says so and the manual steps are still there", async () => {
	await withSettings(
		"/usr/bin/kanatype",
		async (host) => {
			await click(sw(host, "Let AI assistants connect"));
			// No message for the assistant, only the manual steps in their fold.
			expect(codeBlocks(host)).toEqual(manualBlocks(host));
			expect(host.textContent).toContain("could not write its guide");
			await pick(host, "claude-code");
			expect(manualBlocks(host)).toHaveLength(1);
		},
		null,
	);
});

test("the buttons copy exactly what is shown", async () => {
	await withSettings("/usr/bin/kanatype", async (host, _window, notes, copied) => {
		await click(sw(host, "Let AI assistants connect"));
		await pick(host, "codex");
		const buttons = [...host.querySelectorAll("details .mcp-snippet button")];
		expect(buttons.map((b) => b.textContent ?? "")).toEqual([
			"Copy command",
			"Copy configuration",
		]);
		await click(buttons[0]);
		await click(buttons[1]);
		expect(copied).toEqual(manualBlocks(host));
		expect(notes).toEqual(["Copied", "Copied"]);
	});
});

test("if the program path cannot be found, it says so instead of showing a wrong one", async () => {
	await withSettings(null, async (host) => {
		await click(sw(host, "Let AI assistants connect"));
		expect(host.textContent).toContain("could not find its own program path");
		expect(host.querySelector(".mcp-code")).toBeNull();
		expect(host.querySelector(".mcp-client")).toBeNull();
	});
});

test("recent requests are listed newest first, without card content, and can be cleared", async () => {
	await withSettings("/usr/bin/kanatype", async (host) => {
		await click(sw(host, "Let AI assistants connect"));
		await act(async () => {
			recordCall({
				at: Date.UTC(2026, 11, 12, 15, 0, 0),
				tool: "add_cards",
				result: "done",
				count: 3,
			});
			recordCall({
				at: Date.UTC(2026, 11, 12, 15, 5, 0),
				tool: "delete_cards",
				result: "declined",
				count: null,
			});
		});
		const rows = [...host.querySelectorAll(".mcp-log-row")].map((r) => r.textContent ?? "");
		expect(rows).toHaveLength(2);
		expect(rows[0]).toContain("Deleted cards");
		expect(rows[0]).toContain("Declined");
		expect(rows[1]).toContain("Added cards (3)");
		expect(rows[1]).toContain("Done");
		const clear = [...host.querySelectorAll("button")].find(
			(b) => b.textContent === "Clear",
		) as HTMLButtonElement;
		expect(clear.disabled).toBe(false);
		await click(clear);
		expect(host.querySelectorAll(".mcp-log-row")).toHaveLength(0);
		expect(host.textContent).toContain("No requests yet.");
	});
});

test("a folded explanation says what this is, even while the switch is off, and what stays private", async () => {
	await withSettings("C:\\KanaType\\kanatype.exe", async (host) => {
		const explainer = host.querySelector("details.mcp-explainer") as HTMLDetailsElement;
		expect(explainer).not.toBeNull();
		// Folded until asked for, and before the switch (the switch is off by default).
		expect(explainer.hasAttribute("open")).toBe(false);
		expect(
			host
				.querySelector('input[role="switch"], [role="switch"]')
				?.getAttribute("aria-checked"),
		).toBe("false");
		expect(explainer.querySelector("summary")?.textContent).toBe(
			"What assistants can and cannot do",
		);
		const text = explainer.textContent ?? "";
		expect(text).toContain("MCP is a standard way for AI assistants to use other apps");
		expect(text).toContain("Make 30 cards from this vocabulary list");
		expect(text).toContain("Every change asks you first");
		expect(text).toContain("never your practice history or your results");
		expect(text).toContain("opens no network port");
		expect(explainer.querySelectorAll("li")).toHaveLength(8);
	});
});
