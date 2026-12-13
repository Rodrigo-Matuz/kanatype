import { expect, test } from "bun:test";
import {
	CLIENTS,
	claudeCodeCommand,
	codexSnippet,
	configSnippet,
	setupFor,
	vscodeSnippet,
} from "./connect";

test("the configuration starts the program with --mcp, and survives a Windows path", () => {
	const text = configSnippet("C:\\Program Files\\KanaType\\kanatype.exe");
	expect(JSON.parse(text)).toEqual({
		mcpServers: {
			kanatype: { command: "C:\\Program Files\\KanaType\\kanatype.exe", args: ["--mcp"] },
		},
	});
});

test("the Claude Code command quotes the program, even with spaces or odd characters", () => {
	expect(claudeCodeCommand("/usr/bin/kanatype")).toBe(
		'claude mcp add --scope user kanatype -- "/usr/bin/kanatype" --mcp',
	);
	expect(claudeCodeCommand("/home/me/My Apps/kanatype")).toBe(
		'claude mcp add --scope user kanatype -- "/home/me/My Apps/kanatype" --mcp',
	);
	// A Windows path is quoted as it is: its backslashes are separators, not escapes.
	expect(claudeCodeCommand("C:\\Program Files\\KanaType\\kanatype.exe")).toBe(
		'claude mcp add --scope user kanatype -- "C:\\Program Files\\KanaType\\kanatype.exe" --mcp',
	);
	// A quote, dollar or backtick in a folder name cannot end the quoted path early.
	expect(claudeCodeCommand('/tmp/a"b$c`d')).toBe(
		'claude mcp add --scope user kanatype -- "/tmp/a\\"b\\$c\\`d" --mcp',
	);
});

const WINDOWS = "C:\\Program Files\\KanaType\\kanatype.exe";

test("every listed assistant has something to copy, and every copy starts the program with --mcp", () => {
	for (const client of CLIENTS) {
		const parts = setupFor(client, "/usr/bin/kanatype");
		expect(parts.length, client).toBeGreaterThan(0);
		for (const part of parts) {
			// The program and its arguments are shown as two separate things for "other".
			if (part.kind !== "arguments") expect(part.text, client).toContain("/usr/bin/kanatype");
			if (part.kind !== "program") expect(part.text, client).toContain("--mcp");
		}
	}
});

test("VS Code uses its own key and says the server is stdio", () => {
	expect(JSON.parse(vscodeSnippet(WINDOWS))).toEqual({
		servers: { kanatype: { type: "stdio", command: WINDOWS, args: ["--mcp"] } },
	});
});

test("the Codex file escapes a Windows path so it reads back as the same path", () => {
	const text = codexSnippet(WINDOWS);
	expect(text).toBe(
		'[mcp_servers.kanatype]\ncommand = "C:\\\\Program Files\\\\KanaType\\\\kanatype.exe"\nargs = ["--mcp"]',
	);
	// A TOML basic string and a JSON string unescape the same way for these characters.
	const command = JSON.parse(text.split("\n")[1].replace("command = ", ""));
	expect(command).toBe(WINDOWS);
});

test("the other-assistant view gives the program and its arguments separately", () => {
	const parts = setupFor("other", WINDOWS);
	expect(parts.map((p) => p.kind)).toEqual(["program", "arguments", "json"]);
	expect(parts[0].text).toBe(WINDOWS);
	expect(parts[1].text).toBe("--mcp");
});
