import { shortcuts } from "@/lib/core/shortcuts";

/**
 * The desktop app is a webview, so by default it offers browser features that make no sense in
 * an app: the right-click menu (Save as, Print, Inspect…) and page shortcuts (save, print, view
 * source, reload). Text fields keep their own menu for cut, copy and paste.
 */

export function isEditable(target: EventTarget | null): boolean {
	const element = target as { tagName?: string; isContentEditable?: boolean } | null;
	return (
		!!element &&
		(element.tagName === "INPUT" ||
			element.tagName === "TEXTAREA" ||
			!!element.isContentEditable)
	);
}

const BLOCKED_WITH_MODIFIER = new Set(["s", "p", "u", "r"]);

export function blocksBrowserShortcut(
	event: Pick<KeyboardEvent, "key" | "ctrlKey" | "metaKey" | "altKey">,
): boolean {
	if (event.key === "F5") return true;
	return (
		(event.ctrlKey || event.metaKey) &&
		!event.altKey &&
		BLOCKED_WITH_MODIFIER.has(event.key.toLowerCase())
	);
}

export function installDesktopGuards(
	target: Pick<Document, "addEventListener" | "removeEventListener">,
) {
	const onContextMenu = (event: Event) => {
		if (!isEditable(event.target)) event.preventDefault();
	};
	target.addEventListener("contextmenu", onContextMenu);
	// App-wide, even under a dialog.
	const removeKeys = shortcuts.register(
		(event) => {
			if (!blocksBrowserShortcut(event)) return;
			event.preventDefault();
			return true;
		},
		{ layer: "global", whileModal: true },
	);
	return () => {
		target.removeEventListener("contextmenu", onContextMenu);
		removeKeys();
	};
}
