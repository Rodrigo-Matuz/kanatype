import { useSyncExternalStore } from "react";
import type { ToolOutcome } from "./tools";

/**
 * The last requests from AI assistants, for Settings > AI assistants. Kept in memory only, so it
 * is gone when the app closes, and it holds no card content: which tool, when, how it ended and
 * how many cards it touched.
 */
export type LogResult = "done" | "declined" | "timed_out" | "failed";
/**
 * One line of the activity log shown in Settings. `at` is in milliseconds since 1970 and `tool` is
 * the method name, or "unknown" for one that is not a tool. It holds no card or text content.
 */
export type LogEntry = {
	at: number;
	tool: string;
	result: LogResult;
	/** Cards read, added, changed or deleted; null when it does not apply or the request failed. */
	count: number | null;
};

/** How many entries the log keeps; `recordCall` drops the oldest beyond this. */
export const MAX_LOG = 25;

const TOOLS = [
	"list_folders",
	"list_cards",
	"add_cards",
	"update_card",
	"delete_cards",
	"list_texts",
	"get_text",
	"add_text",
	"update_text",
	"delete_texts",
];

/** The value when it is a number, otherwise null. */
const number = (value: unknown) => (typeof value === "number" ? value : null);
/** 1 when the value is exactly `true`, otherwise 0. */
const flag = (value: unknown) => (value === true ? 1 : 0);

/** The one number worth showing for a finished request; never any of the content. */
function countOf(tool: string, result: Record<string, unknown>): number | null {
	switch (tool) {
		case "add_cards":
			return number(result.added);
		case "delete_cards":
		case "delete_texts":
			return number(result.deleted);
		case "update_card":
		case "update_text":
			return flag(result.changed);
		case "add_text":
			return flag(result.added);
		case "list_cards":
		case "get_text":
			return number(result.returned);
		case "list_texts":
			return number(result.total);
		case "list_folders":
			return Array.isArray(result.folders) ? result.folders.length : null;
		default:
			return null;
	}
}

/**
 * The log line for a finished request; `at` is in milliseconds since 1970. A method that is not a
 * known tool is logged as "unknown". A failure is "declined" for the code `denied`, "timed_out"
 * for `timeout` and "failed" otherwise, with no count; a success is "done" with the count from
 * `countOf`.
 */
export function logEntry(method: string, outcome: ToolOutcome, at: number): LogEntry {
	const tool = TOOLS.includes(method) ? method : "unknown";
	if (!outcome.ok) {
		const code = outcome.error.code;
		return {
			at,
			tool,
			result: code === "denied" ? "declined" : code === "timeout" ? "timed_out" : "failed",
			count: null,
		};
	}
	return {
		at,
		tool,
		result: "done",
		count: countOf(tool, outcome.result as Record<string, unknown>),
	};
}

/** A log line, with a number that tells it apart from another made in the same moment. */
export type Logged = LogEntry & { id: number };

let counter = 0;
let entries: readonly Logged[] = [];
const listeners = new Set<() => void>();
/** Tells every subscriber that the log changed. */
const emit = () => {
	for (const listener of listeners) listener();
};

/**
 * Puts the entry first in the log with a new id, keeps only the newest `MAX_LOG` entries and
 * notifies subscribers.
 */
export function recordCall(entry: LogEntry) {
	entries = [{ ...entry, id: ++counter }, ...entries].slice(0, MAX_LOG);
	emit();
}

/** Empties the log and notifies subscribers. */
export function clearLog() {
	entries = [];
	emit();
}

/** Newest first. */
export function useMcpLog(): readonly Logged[] {
	return useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		() => entries,
		() => entries,
	);
}
