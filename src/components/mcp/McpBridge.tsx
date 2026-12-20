import { useEffect, useRef, useState } from "react";
import McpConfirmDialog from "@/components/mcp/McpConfirmDialog";
import { useCardServices } from "@/hooks/storage/useCardServices";
import { useTextServices } from "@/hooks/storage/useTextServices";
import { mcpAlwaysAllow, mcpEnabled, usePreference } from "@/lib/core/preferences";
import {
	listenForRequests,
	replyMcp,
	setMcpEnabled,
	setMcpReady,
	showWindow,
} from "@/lib/mcp/client";
import { recordCall } from "@/lib/mcp/log";
import { confirmation, createRequestHandler, type Shown } from "@/lib/mcp/session";
import { setMcpProblem } from "@/lib/mcp/status";
import { notifyLibraryChanged } from "@/lib/storage/changes";

/**
 * Keeps the local connection for AI assistants open or closed to match the switch in Settings, and
 * returns whether the switch is on. If the connection cannot be opened, the switch goes back off
 * (with "Always allow" withdrawn too) and the reason is kept for Settings to show.
 */
export function useMcpSwitch(connect = setMcpEnabled): boolean {
	const [enabled, setEnabled] = usePreference(mcpEnabled);
	const [, setAlways] = usePreference(mcpAlwaysAllow);
	useEffect(() => {
		let current = true;
		if (enabled) setMcpProblem(null);
		void connect(enabled).then((problem) => {
			// A newer switch change has taken over: its own answer is the one that counts.
			if (!current || !problem) return;
			setMcpProblem(problem);
			setEnabled(false);
			setAlways(false);
		});
		return () => {
			current = false;
		};
	}, [enabled, connect, setEnabled, setAlways]);
	return enabled;
}

/**
 * Connects the app to AI assistants while the switch in Settings is on (desktop app only): keeps
 * the local connection open or closed to match it, and, while open, answers the assistants'
 * requests about the learner's cards. The card database is only opened while the switch is on.
 */
export default function McpBridge() {
	const enabled = useMcpSwitch();
	return enabled ? <Active /> : null;
}

/**
 * Runs while the AI assistant connection is on and both libraries are ready: passes each request
 * to the request handler, which asks the learner through the confirmation dialog unless "always
 * allow" is set, and reports when it is listening. Switching it off, or leaving, declines a
 * question that is still open.
 */
function Active() {
	const services = useCardServices();
	const textServices = useTextServices();
	const [always] = usePreference(mcpAlwaysAllow);
	const alwaysRef = useRef(always);
	alwaysRef.current = always;
	const [shown, setShown] = useState<Shown | null>(null);
	const library = services.state === "ready" ? services.library : null;
	const texts = textServices.state === "ready" ? textServices.library : null;

	useEffect(() => {
		if (!library || !texts) return;
		let stop: (() => void) | null = null;
		let current: Shown | null = null;
		let cancelled = false;
		const ask = confirmation(
			(next) => {
				current = next;
				setShown(next);
				void showWindow();
			},
			() => {
				current = null;
				setShown(null);
			},
		);
		const handle = createRequestHandler({
			library,
			texts,
			alwaysAllow: () => alwaysRef.current,
			ask,
			reply: replyMcp,
			record: recordCall,
			changed: notifyLibraryChanged,
		});
		void listenForRequests(handle).then((unlisten) => {
			if (cancelled) {
				unlisten();
				return;
			}
			stop = unlisten;
			void setMcpReady(true);
		});
		return () => {
			cancelled = true;
			stop?.();
			void setMcpReady(false);
			// Switched off with a question open: it counts as declined.
			current?.decide("deny");
		};
	}, [library, texts]);

	return shown ? <McpConfirmDialog shown={shown} /> : null;
}
