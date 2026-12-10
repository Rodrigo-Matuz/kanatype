import { expect, test } from "bun:test";
import { type Preference, readPreference, windowButtons, writePreference } from "./preferences";

function memoryStorage(initial: Record<string, string> = {}) {
	const values = new Map(Object.entries(initial));
	return {
		values,
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
		removeItem: (key: string) => void values.delete(key),
	};
}

test("window buttons are shown unless the user hid them", () => {
	const storage = memoryStorage();
	expect(readPreference(windowButtons, storage)).toBe(true);
	writePreference(windowButtons, false, storage);
	expect(storage.values.get("kanatype-window-buttons")).toBe("hidden");
	expect(readPreference(windowButtons, storage)).toBe(false);
	writePreference(windowButtons, true, storage);
	expect(storage.values.has("kanatype-window-buttons")).toBe(false);
	expect(readPreference(windowButtons, storage)).toBe(true);
	expect(readPreference(windowButtons, undefined)).toBe(true);
});

test("a throwing parser or broken storage falls back to the default", () => {
	const broken: Preference<number> = {
		key: "x",
		defaultValue: 7,
		parse: () => {
			throw new Error("bad");
		},
		serialize: (value) => String(value),
	};
	expect(readPreference(broken, memoryStorage({ x: "1" }))).toBe(7);
	const failing = {
		getItem: () => {
			throw new Error("denied");
		},
		setItem: () => {
			throw new Error("denied");
		},
		removeItem: () => {
			throw new Error("denied");
		},
	};
	expect(readPreference(windowButtons, failing)).toBe(true);
	expect(() => writePreference(windowButtons, false, failing)).not.toThrow();
});
