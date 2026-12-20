import { invoke, isTauri } from "@tauri-apps/api/core";
import { listen } from "@tauri-apps/api/event";
import type { McpRequest } from "./session";
import type { ToolOutcome } from "./tools";

/**
 * Switches the local connection for AI assistants on or off in the desktop app. Never throws.
 * Returns null when it worked, or the reason it did not (switching on fails when the local
 * connection cannot be opened).
 */
export async function setMcpEnabled(enabled: boolean): Promise<string | null> {
	if (!isTauri()) return null;
	try {
		await invoke("mcp_set_enabled", { enabled });
		return null;
	} catch (error) {
		return typeof error === "string" && error ? error : "unknown error";
	}
}

/** Tells the app whether this page is listening for assistant requests. */
export async function setMcpReady(ready: boolean): Promise<void> {
	if (!isTauri()) return;
	try {
		await invoke("mcp_ready", { ready });
	} catch {
		/* Without it the app answers "not ready", which is true. */
	}
}

/**
 * Sends the outcome of request `id` to the app, which hands it to the assistant that asked: the
 * result when it worked, otherwise the error code and message. Does nothing outside the desktop
 * app. A failure of the call is not caught here, so it can reject.
 */
export async function replyMcp(id: number, outcome: ToolOutcome): Promise<void> {
	if (!isTauri()) return;
	await invoke(
		"mcp_reply",
		outcome.ok
			? { id, ok: true, result: outcome.result }
			: { id, ok: false, code: outcome.error.code, message: outcome.error.message },
	);
}

/** Brings the window forward: a confirmation is waiting. */
export async function showWindow(): Promise<void> {
	if (!isTauri()) return;
	try {
		await invoke("mcp_attention");
	} catch {
		/* The confirmation is on screen either way. */
	}
}

/** Calls `onRequest` for each request from an assistant; returns how to stop. */
export async function listenForRequests(onRequest: (request: McpRequest) => void) {
	return listen<McpRequest>("mcp-request", (event) => onRequest(event.payload));
}

/** Writes the guide an assistant is asked to read; returns where it is, or null if it could not be. */
export async function writeAssistantGuide(text: string): Promise<string | null> {
	if (!isTauri()) return null;
	try {
		return await invoke<string>("mcp_write_guide", { text });
	} catch {
		return null;
	}
}

/** The program an assistant starts to reach KanaType, or null outside the desktop app. */
export async function mcpProgramPath(): Promise<string | null> {
	if (!isTauri()) return null;
	try {
		return (await invoke<string | null>("mcp_info")) ?? null;
	} catch {
		return null;
	}
}
