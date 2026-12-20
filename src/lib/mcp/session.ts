import type { CardLibrary } from "@/lib/cards/library";
import type { TextLibrary } from "@/lib/textTyping/library";
import { type LogEntry, logEntry } from "./log";
import { runTextTool, TEXT_METHODS, type TextMethod } from "./textTools";
import {
	type Ask,
	type Change,
	MCP_METHODS,
	type McpMethod,
	runTool,
	type ToolOutcome,
	type Verdict,
} from "./tools";

/** How long a confirmation waits for the learner. Most assistants stop waiting for a tool at about 60 s. */
export const CONFIRM_MS = 55_000;

/**
 * A request from an assistant as the app's bridge delivers it in the `mcp-request` event. `id`
 * pairs the reply with the request, and `params` is exactly what the assistant sent, not yet
 * checked.
 */
export type McpRequest = { id: number; method: string; params: unknown };

/** The window the learner answers in. `decide` may be called once; later calls do nothing. */
export type Shown = {
	change: Change;
	/** When the confirmation gives up, in milliseconds since 1970. */
	deadline: number;
	decide: (verdict: "allow" | "deny") => void;
};

/** True when the method is one of the card tools. */
const isMethod = (method: string): method is McpMethod =>
	(MCP_METHODS as readonly string[]).includes(method);
/** True when the method is one of the text tools. */
const isTextMethod = (method: string): method is TextMethod =>
	(TEXT_METHODS as readonly string[]).includes(method);

/** Methods that change cards or texts: handled one at a time, so two confirmations never overlap. */
const CHANGES = new Set<string>([
	"add_cards",
	"update_card",
	"delete_cards",
	"add_text",
	"update_text",
	"delete_texts",
]);

/**
 * An `Ask` that shows the learner a confirmation, hides it once answered, and answers "timeout"
 * on its own if nobody does within `ms`.
 */
export function confirmation(
	show: (shown: Shown) => void,
	hide: () => void,
	ms = CONFIRM_MS,
	now: () => number = Date.now,
): Ask {
	return (change) =>
		new Promise<Verdict>((resolve) => {
			let finished = false;
			const finish = (verdict: Verdict) => {
				if (finished) return;
				finished = true;
				clearTimeout(timer);
				hide();
				resolve(verdict);
			};
			const timer = setTimeout(() => finish("timeout"), ms);
			show({ change, deadline: now() + ms, decide: finish });
		});
}

type Deps = {
	library: CardLibrary;
	texts: TextLibrary;
	/** Read at each request, so switching "Always allow" takes effect at once. */
	alwaysAllow: () => boolean;
	ask: Ask;
	reply: (id: number, outcome: ToolOutcome) => void | Promise<void>;
	/** Told how each request ended, for the log in Settings. */
	record?: (entry: LogEntry) => void;
	/** Told after a change went through, so pages showing the cards or texts can reload. */
	changed?: () => void;
	now?: () => number;
};

/**
 * Handles requests from the app's bridge. Reading is answered at once; changes wait their turn.
 * Every request gets exactly one reply, even when something goes wrong.
 */
export function createRequestHandler(deps: Deps): (request: McpRequest) => void {
	let changes: Promise<void> = Promise.resolve();
	const answer = async (request: McpRequest) => {
		let outcome: ToolOutcome;
		if (isTextMethod(request.method)) {
			outcome = await runTextTool(
				deps.texts,
				request.method,
				request.params,
				deps.ask,
				deps.alwaysAllow(),
			);
		} else if (!isMethod(request.method)) {
			outcome = {
				ok: false,
				error: { code: "bad_params", message: "KanaType does not know that request." },
			};
		} else {
			outcome = await runTool(
				deps.library,
				request.method,
				request.params,
				deps.ask,
				deps.alwaysAllow(),
			);
		}
		deps.record?.(logEntry(request.method, outcome, (deps.now ?? Date.now)()));
		if (outcome.ok && CHANGES.has(request.method)) deps.changed?.();
		try {
			await deps.reply(request.id, outcome);
		} catch {
			// The app stopped waiting; there is nobody left to tell.
		}
	};
	return (request) => {
		if (CHANGES.has(request.method)) {
			changes = changes.then(() => answer(request));
		} else {
			void answer(request);
		}
	};
}
