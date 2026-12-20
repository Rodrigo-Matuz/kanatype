import { expect, test } from "bun:test";
import { newId } from "./id";

const UUID_V4 = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

test("ids are UUID v4 text, and different each time", () => {
	const ids = Array.from({ length: 50 }, newId);
	for (const id of ids) expect(id).toMatch(UUID_V4);
	expect(new Set(ids).size).toBe(50);
});

test("without crypto.randomUUID the fallback makes the same kind of id", () => {
	const original = globalThis.crypto.randomUUID;
	try {
		Object.defineProperty(globalThis.crypto, "randomUUID", {
			value: undefined,
			configurable: true,
		});
		const ids = Array.from({ length: 50 }, newId);
		for (const id of ids) expect(id).toMatch(UUID_V4);
		expect(new Set(ids).size).toBe(50);
	} finally {
		Object.defineProperty(globalThis.crypto, "randomUUID", {
			value: original,
			configurable: true,
		});
	}
});
