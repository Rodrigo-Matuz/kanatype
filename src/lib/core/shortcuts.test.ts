import { expect, test } from "bun:test";
import { createShortcuts, hasModifier, isComposing, isTypingTarget } from "./shortcuts";

function fakeTarget() {
	const listeners = new Map<string, Set<EventListener>>();
	return {
		listeners,
		addEventListener: (type: string, fn: EventListener) =>
			listeners.set(type, (listeners.get(type) ?? new Set()).add(fn)),
		removeEventListener: (type: string, fn: EventListener) => listeners.get(type)?.delete(fn),
		fire(type: string, init: Partial<KeyboardEvent> = {}) {
			const event = { type, key: "x", ...init } as KeyboardEvent;
			for (const fn of listeners.get(type) ?? []) fn(event);
		},
		count: () => [...listeners.values()].reduce((sum, set) => sum + set.size, 0),
	};
}

test("higher layers see a key first and can stop it", () => {
	const target = fakeTarget();
	const keys = createShortcuts(() => target);
	const seen: string[] = [];
	keys.register(() => void seen.push("global"), { layer: "global" });
	keys.register(() => void seen.push("page"), { layer: "page" });
	keys.register(
		() => {
			seen.push("menu");
			return true;
		},
		{ layer: "menu" },
	);
	target.fire("keydown");
	expect(seen).toEqual(["menu"]);
	const unregister = keys.register(() => void seen.push("late"), { layer: "page" });
	unregister();
});

test("a handler that does not handle the key lets lower layers run", () => {
	const target = fakeTarget();
	const keys = createShortcuts(() => target);
	const seen: string[] = [];
	keys.register(() => void seen.push("page"), { layer: "page" });
	keys.register(() => void seen.push("global"), { layer: "global" });
	target.fire("keydown");
	expect(seen).toEqual(["page", "global"]);
});

test("keydown and keyup handlers are separate", () => {
	const target = fakeTarget();
	const keys = createShortcuts(() => target);
	const seen: string[] = [];
	keys.register(() => void seen.push("down"), { layer: "page" });
	keys.register(() => void seen.push("up"), { layer: "page", phase: "keyup" });
	target.fire("keyup");
	target.fire("keydown");
	expect(seen).toEqual(["up", "down"]);
});

test("an open dialog silences everything except whileModal handlers", () => {
	const target = fakeTarget();
	const keys = createShortcuts(() => target);
	const seen: string[] = [];
	keys.register(() => void seen.push("page"), { layer: "page" });
	keys.register(() => void seen.push("guard"), { layer: "global", whileModal: true });
	keys.modal(true);
	keys.modal(true);
	target.fire("keydown");
	keys.modal(false);
	target.fire("keydown");
	expect(seen).toEqual(["guard", "guard"]);
	keys.modal(false);
	target.fire("keydown");
	expect(seen.slice(2)).toEqual(["page", "guard"]);
	keys.modal(false);
});

test("the listener exists only while something is registered", () => {
	const target = fakeTarget();
	const keys = createShortcuts(() => target);
	expect(target.count()).toBe(0);
	const a = keys.register(() => undefined, { layer: "page" });
	const b = keys.register(() => undefined, { layer: "page" });
	expect(target.count()).toBe(2);
	a();
	expect(target.count()).toBe(2);
	b();
	expect(target.count()).toBe(0);
});

test("predicates: typing targets, IME composition and modifiers", () => {
	const inside = { closest: (selector: string) => (selector.includes("input") ? {} : null) };
	expect(isTypingTarget(inside as unknown as EventTarget)).toBe(true);
	expect(isTypingTarget({ closest: () => null } as unknown as EventTarget)).toBe(false);
	expect(isTypingTarget(null)).toBe(false);
	expect(isComposing({ isComposing: true, keyCode: 65 })).toBe(true);
	expect(isComposing({ isComposing: false, keyCode: 229 })).toBe(true);
	expect(isComposing({ isComposing: false, keyCode: 65 })).toBe(false);
	expect(hasModifier({ ctrlKey: true, metaKey: false, altKey: false })).toBe(true);
	expect(hasModifier({ ctrlKey: false, metaKey: false, altKey: false })).toBe(false);
});
