import { expect, test } from "bun:test";
import { assistantGuide } from "./guide";

const WINDOWS = "C:\\Program Files\\KanaType\\kanatype.exe";

test("the guide gives the exact program in every form an assistant might need", () => {
	const guide = assistantGuide(WINDOWS);
	expect(guide).toContain(`command: \`${WINDOWS}\``);
	expect(guide).toContain(`claude mcp add --scope user kanatype -- "${WINDOWS}" --mcp`);
	expect(guide).toContain(`codex mcp add kanatype -- "${WINDOWS}" --mcp`);
	// The JSON forms are real JSON that reads back as the same program.
	const blocks = [...guide.matchAll(/```json\n([\s\S]*?)\n\s*```/g)].map((m) => m[1]);
	expect(blocks).toHaveLength(2);
	const [desktop, vscode] = blocks.map((block) => JSON.parse(block.replace(/^ {3}/gm, "")));
	expect(desktop.mcpServers.kanatype.command).toBe(WINDOWS);
	expect(vscode.servers.kanatype.command).toBe(WINDOWS);
});

test("the guide asks the assistant to tell the user and wait before changing anything", () => {
	const guide = assistantGuide("/usr/bin/kanatype");
	expect(guide).toMatch(/Ask first\./);
	expect(guide.indexOf("Ask first.")).toBeLessThan(
		guide.indexOf("Add a local (stdio) MCP server"),
	);
	expect(guide).toContain("wait for a yes");
	expect(guide).toContain("cannot see your practice history");
});

test("the guide holds no key and sends the assistant nowhere else", () => {
	const guide = assistantGuide("/usr/bin/kanatype");
	expect(guide).not.toMatch(/https?:\/\//);
	expect(guide).toContain("Read, copy or write anything in KanaType's data folder");
	// Only the program's own path is ever written into it.
	expect(assistantGuide("/a")).not.toBe(assistantGuide("/b"));
	expect(assistantGuide("/a").split("/a").join("/b")).toBe(assistantGuide("/b"));
});

test("every tool the guide names exists", async () => {
	const guide = assistantGuide("/usr/bin/kanatype");
	const named = new Set(
		[...guide.matchAll(/`(list_\w+|get_\w+|update_\w+|ping)`/g)].map((m) => m[1]),
	);
	const { readFileSync } = await import("node:fs");
	const source = readFileSync("src-tauri/src/mcp/mod.rs", "utf8");
	for (const name of named) expect(source, name).toContain(`fn ${name}`);
});
