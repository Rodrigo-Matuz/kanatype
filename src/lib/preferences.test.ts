import { expect, test } from "bun:test";
import { readWindowButtons, setWindowButtons } from "./preferences";

function memoryStorage() {
	const values = new Map<string, string>();
	return {
		getItem: (key: string) => values.get(key) ?? null,
		setItem: (key: string, value: string) => void values.set(key, value),
		removeItem: (key: string) => void values.delete(key),
	} as unknown as Storage;
}

test("window buttons are shown unless the user hid them", () => {
	const storage = memoryStorage();
	expect(readWindowButtons(storage)).toBe(true);
	setWindowButtons(false, storage);
	expect(readWindowButtons(storage)).toBe(false);
	setWindowButtons(true, storage);
	expect(readWindowButtons(storage)).toBe(true);
	expect(readWindowButtons(undefined)).toBe(true);
});
