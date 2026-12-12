/**
 * What a person copies into an assistant to connect it: the program to start and `--mcp`. Pure,
 * so the exact text is tested.
 */
export function configSnippet(program: string): string {
	return JSON.stringify(
		{ mcpServers: { kanatype: { command: program, args: ["--mcp"] } } },
		null,
		2,
	);
}

/** The same connection as one command for Claude Code. */
export function claudeCodeCommand(program: string): string {
	// Quoted, because a program folder often has spaces. A Windows path needs no escaping inside
	// double quotes (a backslash there is a plain separator); in a Unix shell a backslash, quote,
	// dollar sign or backtick would otherwise end or change the quoted text.
	const safe = WINDOWS_PATH.test(program) ? program : program.replace(SHELL_SPECIAL, "\\$1");
	return `claude mcp add kanatype -- "${safe}" --mcp`;
}

/** A path that starts with a drive letter or two backslashes. */
const WINDOWS_PATH = /^[A-Za-z]:[\\/]|^\\\\/;
/** Characters a Unix shell treats specially inside double quotes. */
const SHELL_SPECIAL = /(["\\$`])/g;
