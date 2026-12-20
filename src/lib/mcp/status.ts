import { useSyncExternalStore } from "react";

/**
 * Why AI assistants could not be switched on (for example the local connection could not be
 * opened), shown next to the switch in Settings. In memory only, and gone once the switch is tried
 * again or the app closes.
 */
let problem: string | null = null;
const listeners = new Set<() => void>();

/** Sets the message, or clears it with null. Subscribers are told only when the value changed. */
export function setMcpProblem(message: string | null) {
	if (problem === message) return;
	problem = message;
	for (const listener of listeners) listener();
}

/** The current message, or null; the component renders again when it changes. */
export function useMcpProblem(): string | null {
	return useSyncExternalStore(
		(listener) => {
			listeners.add(listener);
			return () => {
				listeners.delete(listener);
			};
		},
		() => problem,
		() => problem,
	);
}
