import { useEffect, useRef, useState } from "react";
import McpConfirmDialog from "@/components/mcp/McpConfirmDialog";
import { useCardServices } from "@/hooks/useCardServices";
import { useTextServices } from "@/hooks/useTextServices";
import {
	listenForRequests,
	replyMcp,
	setMcpEnabled,
	setMcpReady,
	showWindow,
} from "@/lib/mcp/client";
import { recordCall } from "@/lib/mcp/log";
import { confirmation, createRequestHandler, type Shown } from "@/lib/mcp/session";
import { mcpAlwaysAllow, mcpEnabled, usePreference } from "@/lib/preferences";
import { notifyLibraryChanged } from "@/lib/storage/changes";

/**
 * Connects the app to AI assistants while the switch in Settings is on (desktop app only): keeps
 * the local connection open or closed to match it, and, while open, answers the assistants'
 * requests about the learner's cards. The card database is only opened while the switch is on.
 */
export default function McpBridge() {
	const [enabled] = usePreference(mcpEnabled);
	useEffect(() => {
		void setMcpEnabled(enabled);
	}, [enabled]);
	return enabled ? <Active /> : null;
}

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
