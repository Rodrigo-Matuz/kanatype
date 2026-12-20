import { useEffect, useRef } from "react";

/**
 * One keyboard layer for the whole app. Handlers register with a layer, and a key event goes to
 * them from the top layer down until one reports it handled, so a menu's Escape wins over a
 * page shortcut and nothing fires underneath an open dialog. Dialogs keep handling their own
 * keys locally (focus trap, Escape) and just announce themselves with `useModalShield`.
 */
export type Layer = "menu" | "page" | "global";

const PRIORITY: Record<Layer, number> = { menu: 2, page: 1, global: 0 };

/**
 * How a shortcut handler registers: its layer, which key event it listens to, and whether it still
 * runs while a dialog is open.
 */
export type ShortcutOptions = {
	layer: Layer;
	/** Default "keydown". */
	phase?: "keydown" | "keyup";
	/** Also run while a dialog is open (for app-wide keys such as the desktop guards). */
	whileModal?: boolean;
};

/** Return true when the event was handled: lower layers then do not see it. */
// biome-ignore lint/suspicious/noConfusingVoidType: handlers that do not handle the event return nothing, and callers pass them as they are
export type ShortcutHandler = (event: KeyboardEvent) => boolean | undefined | void;

type Entry = ShortcutOptions & { handler: ShortcutHandler };
type EventTargetLike = Pick<EventTarget, "addEventListener" | "removeEventListener">;

/** An element that takes typed text, or sits inside one. */
export function isTypingTarget(target: EventTarget | null): boolean {
	const element = target as Element | null;
	return (
		typeof element?.closest === "function" &&
		element.closest("input, select, textarea, [contenteditable]") !== null
	);
}

/** An IME is composing text: keys belong to the IME, not to shortcuts. */
export function isComposing(event: Pick<KeyboardEvent, "isComposing" | "keyCode">): boolean {
	return event.isComposing || event.keyCode === 229;
}

/**
 * Whether Ctrl, Meta or Alt is held (the key is then a command, not typing). Shift counts only
 * when `shift` is true.
 */
export function hasModifier(
	event: Pick<KeyboardEvent, "ctrlKey" | "metaKey" | "altKey">,
	{ shift = false }: { shift?: boolean } = {},
): boolean {
	return (
		event.ctrlKey ||
		event.metaKey ||
		event.altKey ||
		(shift && "shiftKey" in event && !!event.shiftKey)
	);
}

/**
 * Creates a keyboard layer. `resolveTarget` is called when the first handler registers, to find
 * what to listen on; the listeners come off again when the last handler unregisters. `register`
 * returns the function that unregisters its handler.
 */
export function createShortcuts(resolveTarget: () => EventTargetLike | undefined) {
	const entries = new Set<Entry>();
	let modals = 0;
	let attached: EventTargetLike | undefined;

	function dispatch(event: KeyboardEvent) {
		const type = event.type === "keyup" ? "keyup" : "keydown";
		const active = [...entries]
			.filter(
				(entry) =>
					(entry.phase ?? "keydown") === type && (modals === 0 || entry.whileModal),
			)
			.sort((a, b) => PRIORITY[b.layer] - PRIORITY[a.layer]);
		for (const entry of active) if (entry.handler(event)) return;
	}

	function sync() {
		if (entries.size > 0 && !attached) {
			attached = resolveTarget();
			attached?.addEventListener("keydown", dispatch as EventListener);
			attached?.addEventListener("keyup", dispatch as EventListener);
		} else if (entries.size === 0 && attached) {
			attached.removeEventListener("keydown", dispatch as EventListener);
			attached.removeEventListener("keyup", dispatch as EventListener);
			attached = undefined;
		}
	}

	return {
		register(handler: ShortcutHandler, options: ShortcutOptions) {
			const entry: Entry = { ...options, handler };
			entries.add(entry);
			sync();
			return () => {
				entries.delete(entry);
				sync();
			};
		},
		/** A dialog opened (true) or closed (false). Nests. */
		modal(open: boolean) {
			modals = Math.max(0, modals + (open ? 1 : -1));
		},
		dispatch,
	};
}

/** The app's keyboard layer, attached to the window while any handler is registered. */
export const shortcuts = createShortcuts(() => globalThis.window);

/** Registers a handler while the component is mounted (and `enabled`); always calls the latest one. */
export function useShortcut(handler: ShortcutHandler, options: ShortcutOptions, enabled = true) {
	const latest = useRef(handler);
	latest.current = handler;
	const { layer, phase, whileModal } = options;
	useEffect(() => {
		if (!enabled) return;
		return shortcuts.register((event) => latest.current(event), { layer, phase, whileModal });
	}, [enabled, layer, phase, whileModal]);
}

/** While `active`, page and menu shortcuts stay quiet (a dialog is open). */
export function useModalShield(active = true) {
	useEffect(() => {
		if (!active) return;
		shortcuts.modal(true);
		return () => shortcuts.modal(false);
	}, [active]);
}
