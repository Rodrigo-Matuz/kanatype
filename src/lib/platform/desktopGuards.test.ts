import { expect, test } from "bun:test";
import { blocksBrowserShortcut, installDesktopGuards, isEditable } from "./desktopGuards";

const key = (value: string, modifiers: Partial<KeyboardEvent> = {}) => ({
	key: value,
	ctrlKey: false,
	metaKey: false,
	altKey: false,
	...modifiers,
});

test("save, print, view source and reload are blocked; editing shortcuts are not", () => {
	for (const letter of ["s", "S", "p", "u", "r"]) {
		expect(blocksBrowserShortcut(key(letter, { ctrlKey: true }))).toBe(true);
	}
	expect(blocksBrowserShortcut(key("s", { metaKey: true }))).toBe(true);
	expect(blocksBrowserShortcut(key("F5"))).toBe(true);
	for (const letter of ["c", "v", "x", "a", "z"]) {
		expect(blocksBrowserShortcut(key(letter, { ctrlKey: true }))).toBe(false);
	}
	expect(blocksBrowserShortcut(key("s"))).toBe(false);
	expect(blocksBrowserShortcut(key("s", { ctrlKey: true, altKey: true }))).toBe(false);
});

test("the context menu is blocked except in text fields", () => {
	const listeners = new Map<string, (event: Event) => void>();
	const target = {
		addEventListener: (type: string, listener: (event: Event) => void) =>
			listeners.set(type, listener),
		removeEventListener: (type: string) => listeners.delete(type),
	} as unknown as Document;
	const remove = installDesktopGuards(target);
	const open = (element: object) => {
		let prevented = false;
		listeners.get("contextmenu")?.({
			target: element,
			preventDefault: () => {
				prevented = true;
			},
		} as unknown as Event);
		return prevented;
	};
	expect(open({ tagName: "DIV" })).toBe(true);
	expect(open({ tagName: "INPUT" })).toBe(false);
	expect(isEditable({ tagName: "P", isContentEditable: true } as unknown as EventTarget)).toBe(
		true,
	);
	remove();
	expect(listeners.size).toBe(0);
});
