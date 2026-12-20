/**
 * What a person copies into an assistant to connect it: the program to start and `--mcp`. Pure,
 * so the exact text is tested.
 */

/** The assistants the Settings page has instructions for, in the order they are listed. */
export const CLIENTS = [
	"claude-desktop",
	"claude-code",
	"cursor",
	"vscode",
	"codex",
	"gemini",
	"other",
] as const;

/** An assistant the Settings page has setup instructions for; `CLIENTS` lists them. */
export type Client = (typeof CLIENTS)[number];

/** One thing to copy, and what kind of thing it is (the page names and labels each kind). */
export type SetupPart = {
	kind: "json" | "toml" | "command" | "program" | "arguments";
	text: string;
};

const ARGUMENTS = ["--mcp"];

/** The `mcpServers` list that Claude Desktop, Cursor, Gemini CLI and others read. */
export function configSnippet(program: string): string {
	return JSON.stringify(
		{ mcpServers: { kanatype: { command: program, args: ARGUMENTS } } },
		null,
		2,
	);
}

/** VS Code names the list `servers` and wants the kind of server spelt out. */
export function vscodeSnippet(program: string): string {
	return JSON.stringify(
		{ servers: { kanatype: { type: "stdio", command: program, args: ARGUMENTS } } },
		null,
		2,
	);
}

/** Codex reads TOML. A JSON string is also a valid TOML string, with the same escapes. */
export function codexSnippet(program: string): string {
	return [
		"[mcp_servers.kanatype]",
		`command = ${JSON.stringify(program)}`,
		`args = ${JSON.stringify(ARGUMENTS)}`,
	].join("\n");
}

/** The same connection as one command for Claude Code, for every folder you work in. */
export function claudeCodeCommand(program: string): string {
	return `claude mcp add --scope user kanatype -- ${quoted(program)} --mcp`;
}

/** The same connection as one command for Codex. */
export function codexCommand(program: string): string {
	return `codex mcp add kanatype -- ${quoted(program)} --mcp`;
}

/** What to copy for one assistant. */
export function setupFor(client: Client, program: string): SetupPart[] {
	switch (client) {
		case "claude-desktop":
		case "cursor":
		case "gemini":
			return [{ kind: "json", text: configSnippet(program) }];
		case "claude-code":
			return [{ kind: "command", text: claudeCodeCommand(program) }];
		case "vscode":
			return [{ kind: "json", text: vscodeSnippet(program) }];
		case "codex":
			return [
				{ kind: "command", text: codexCommand(program) },
				{ kind: "toml", text: codexSnippet(program) },
			];
		case "other":
			return [
				{ kind: "program", text: program },
				{ kind: "arguments", text: ARGUMENTS.join(" ") },
				{ kind: "json", text: configSnippet(program) },
			];
	}
}

/** The program in double quotes, because a program folder often has spaces. */
function quoted(program: string): string {
	// A Windows path needs no escaping inside double quotes (a backslash there is a plain
	// separator); in a Unix shell a backslash, quote, dollar sign or backtick would otherwise end
	// or change the quoted text.
	const safe = WINDOWS_PATH.test(program) ? program : program.replace(SHELL_SPECIAL, "\\$1");
	return `"${safe}"`;
}

/** A path that starts with a drive letter or two backslashes. */
const WINDOWS_PATH = /^[A-Za-z]:[\\/]|^\\\\/;
/** Characters a Unix shell treats specially inside double quotes. */
const SHELL_SPECIAL = /(["\\$`])/g;
