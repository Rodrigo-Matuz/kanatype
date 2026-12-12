import { expect, test } from "bun:test";
import { claudeCodeCommand, configSnippet } from "./connect";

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
		'claude mcp add kanatype -- "/usr/bin/kanatype" --mcp',
	);
	expect(claudeCodeCommand("/home/me/My Apps/kanatype")).toBe(
		'claude mcp add kanatype -- "/home/me/My Apps/kanatype" --mcp',
	);
	// A Windows path is quoted as it is: its backslashes are separators, not escapes.
	expect(claudeCodeCommand("C:\\Program Files\\KanaType\\kanatype.exe")).toBe(
		'claude mcp add kanatype -- "C:\\Program Files\\KanaType\\kanatype.exe" --mcp',
	);
	// A quote, dollar or backtick in a folder name cannot end the quoted path early.
	expect(claudeCodeCommand('/tmp/a"b$c`d')).toBe(
		'claude mcp add kanatype -- "/tmp/a\\"b\\$c\\`d" --mcp',
	);
});
