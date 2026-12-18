import { afterEach, expect, test } from "bun:test";
import { installFakeTauri } from "@/testing/fakeTauri";
import {
	listenForRequests,
	mcpProgramPath,
	replyMcp,
	setMcpEnabled,
	setMcpReady,
	showWindow,
	writeAssistantGuide,
} from "./client";

let tauri: ReturnType<typeof installFakeTauri> | null = null;
afterEach(() => {
	tauri?.restore();
	tauri = null;
});
const fake = (handlers: Parameters<typeof installFakeTauri>[0] = {}) => {
	tauri = installFakeTauri(handlers);
	return tauri;
};
const refuse = (reason: unknown) => () => Promise.reject(reason);

test("outside the desktop app nothing is invoked and every call is a quiet no-op", async () => {
	// No fake runtime: `isTauri()` is false, as in the browser.
	expect(await setMcpEnabled(true)).toBeNull();
	await setMcpReady(true);
	await replyMcp(1, { ok: true, result: {} });
	await showWindow();
	expect(await writeAssistantGuide("guide")).toBeNull();
	expect(await mcpProgramPath()).toBeNull();
});

test("switching on or off tells the app, and says nothing when it worked", async () => {
	const { calls } = fake({ mcp_set_enabled: () => undefined });
	expect(await setMcpEnabled(true)).toBeNull();
	expect(await setMcpEnabled(false)).toBeNull();
	expect(calls).toEqual([
		{ cmd: "mcp_set_enabled", args: { enabled: true } },
		{ cmd: "mcp_set_enabled", args: { enabled: false } },
	]);
});

test("switching on when the app cannot listen gives back the reason and never throws", async () => {
	fake({
		mcp_set_enabled: refuse("AI assistants cannot listen: address already in use"),
	});
	expect(await setMcpEnabled(true)).toBe("AI assistants cannot listen: address already in use");
	tauri?.restore();
	// An error that is not a message, or an empty one, still comes back as something to show.
	fake({ mcp_set_enabled: refuse(new Error("boom")) });
	expect(await setMcpEnabled(true)).toBe("unknown error");
	tauri?.restore();
	fake({ mcp_set_enabled: refuse("") });
	expect(await setMcpEnabled(true)).toBe("unknown error");
});

test("readiness and window requests tell the app, and a failure is swallowed", async () => {
	const { calls } = fake({ mcp_ready: () => undefined, mcp_attention: () => undefined });
	await setMcpReady(true);
	await showWindow();
	expect(calls).toEqual([
		{ cmd: "mcp_ready", args: { ready: true } },
		{ cmd: "mcp_attention", args: {} },
	]);
	tauri?.restore();
	fake({ mcp_ready: refuse("no"), mcp_attention: refuse("no") });
	await setMcpReady(false);
	await showWindow();
});

test("a reply carries the result, or the error code and message, under the request id", async () => {
	const { calls } = fake({ mcp_reply: () => undefined });
	await replyMcp(7, { ok: true, result: { cards: 3 } });
	await replyMcp(8, { ok: false, error: { code: "denied", message: "The learner said no." } });
	expect(calls.map((call) => call.args)).toEqual([
		{ id: 7, ok: true, result: { cards: 3 } },
		{ id: 8, ok: false, code: "denied", message: "The learner said no." },
	]);
});

test("the guide path and the program path come back, or null when the app cannot say", async () => {
	fake({ mcp_write_guide: () => "/data/guide.md", mcp_info: () => "/apps/kanatype" });
	expect(await writeAssistantGuide("text")).toBe("/data/guide.md");
	expect(await mcpProgramPath()).toBe("/apps/kanatype");
	expect(tauri?.calls[0]).toEqual({ cmd: "mcp_write_guide", args: { text: "text" } });
	tauri?.restore();
	fake({ mcp_write_guide: refuse("disk full"), mcp_info: () => null });
	expect(await writeAssistantGuide("text")).toBeNull();
	expect(await mcpProgramPath()).toBeNull();
	tauri?.restore();
	fake({ mcp_info: refuse("not available") });
	expect(await mcpProgramPath()).toBeNull();
});

test("requests from an assistant reach the handler, and stopping ends the listening", async () => {
	let handler = 0;
	const { calls, emit } = fake({
		"plugin:event|listen": (args) => {
			handler = (args as { handler: number }).handler;
			return 5;
		},
		"plugin:event|unlisten": () => undefined,
	});
	const seen: unknown[] = [];
	const stop = await listenForRequests((request) => seen.push(request));
	expect(calls[0].args).toMatchObject({ event: "mcp-request" });
	emit(handler, { event: "mcp-request", id: 5, payload: { id: 3, method: "list_folders" } });
	expect(seen).toEqual([{ id: 3, method: "list_folders" }]);
	stop();
	expect(calls.map((call) => call.cmd)).toContain("plugin:event|unlisten");
});
