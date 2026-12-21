import { afterEach, expect, test } from "bun:test";
import { clearLog, logEntry, MAX_LOG, recordCall, useMcpLog } from "./log";
import type { ToolOutcome } from "./tools";

const ok = (result: unknown): ToolOutcome => ({ ok: true, result });
const bad = (code: "denied" | "timeout" | "bad_params" | "not_found"): ToolOutcome => ({
	ok: false,
	error: { code, message: "x" },
});

afterEach(clearLog);

/** What the log hook returned the last time `Probe` was drawn. */
let seen: readonly { at: number; id: number }[] = [];
const Probe = () => {
	seen = useMcpLog();
	return null;
};

test("an entry says which tool, how it ended and how many cards, and nothing from the cards", () => {
	expect(
		logEntry("add_cards", ok({ added: 3, alreadyThere: 1, notAddedLibraryFull: 0 }), 5),
	).toEqual({
		at: 5,
		tool: "add_cards",
		result: "done",
		count: 3,
	});
	expect(logEntry("delete_cards", ok({ deleted: 2, notFound: [] }), 1).count).toBe(2);
	expect(logEntry("update_card", ok({ changed: true }), 1).count).toBe(1);
	expect(logEntry("update_card", ok({ changed: false }), 1).count).toBe(0);
	expect(
		logEntry("list_cards", ok({ total: 50, returned: 20, cards: [{ question: "秘密" }] }), 1)
			.count,
	).toBe(20);
	expect(logEntry("list_folders", ok({ cards: 9, folders: [{}, {}] }), 1).count).toBe(2);
	// Whatever the result held, only the kept fields are in the entry.
	const entry = logEntry("list_cards", ok({ returned: 1, cards: [{ question: "秘密" }] }), 1);
	expect(JSON.stringify(entry)).not.toContain("秘密");
	expect(Object.keys(entry).sort()).toEqual(["at", "count", "result", "tool"]);
});

test("text requests are logged by name and size, never by what the text says", () => {
	expect(logEntry("list_texts", ok({ total: 4, texts: [{ title: "秘密" }] }), 1)).toEqual({
		at: 1,
		tool: "list_texts",
		result: "done",
		count: 4,
	});
	expect(logEntry("get_text", ok({ returned: 120, content: "秘密" }), 1).count).toBe(120);
	expect(logEntry("add_text", ok({ added: true }), 1).count).toBe(1);
	expect(logEntry("add_text", ok({ added: false, alreadyThere: true }), 1).count).toBe(0);
	expect(
		JSON.stringify(logEntry("get_text", ok({ returned: 1, content: "秘密" }), 1)),
	).not.toContain("秘密");
	expect(logEntry("update_text", ok({ changed: true, title: "秘密" }), 1).count).toBe(1);
	expect(logEntry("update_text", ok({ changed: false }), 1).count).toBe(0);
	expect(logEntry("add_text", bad("denied"), 1).result).toBe("declined");
});

test("refusals, silence and mistakes are told apart", () => {
	expect(logEntry("add_cards", bad("denied"), 1)).toMatchObject({
		result: "declined",
		count: null,
	});
	expect(logEntry("add_cards", bad("timeout"), 1).result).toBe("timed_out");
	expect(logEntry("add_cards", bad("bad_params"), 1).result).toBe("failed");
	expect(logEntry("update_card", bad("not_found"), 1).result).toBe("failed");
	// An unknown method is never stored under the name the assistant sent.
	expect(logEntry("<script>", bad("bad_params"), 1).tool).toBe("unknown");
});

test("the log keeps the newest few and can be cleared", async () => {
	expect(typeof useMcpLog).toBe("function");
	for (let i = 0; i < MAX_LOG + 5; i++) {
		recordCall({ at: i, tool: "list_cards", result: "done", count: i });
	}
	const { renderToStaticMarkup } = await import("react-dom/server");
	renderToStaticMarkup(<Probe />);
	expect(seen).toHaveLength(MAX_LOG);
	expect(seen[0].at).toBe(MAX_LOG + 4);
	expect(new Set(seen.map((entry) => entry.id)).size).toBe(MAX_LOG);
	clearLog();
	renderToStaticMarkup(<Probe />);
	expect(seen).toHaveLength(0);
});

test("a text deletion logs only how many went, never a title", () => {
	expect(logEntry("delete_texts", ok({ deleted: 3, notFound: [] }), 1).count).toBe(3);
	expect(logEntry("delete_texts", bad("denied"), 1).result).toBe("declined");
});
