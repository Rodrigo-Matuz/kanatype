import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { catalogFiles, firstOutOfOrder, sortCatalog } from "./sort-locales";

test("keys are put in order and the file keeps its format", () => {
	const text = '{\n\t"b.two": "2",\n\t"a.one": "1",\n\t"b.one": "x \\" y"\n}\n';
	expect(sortCatalog(text)).toBe(
		'{\n\t"a.one": "1",\n\t"b.one": "x \\" y",\n\t"b.two": "2"\n}\n',
	);
});

test("sorting is by code unit, so it is the same on every machine", () => {
	const sorted = sortCatalog('{"b":"","B":"","a":"","_":"","a.b":"","a-b":""}');
	expect(Object.keys(JSON.parse(sorted))).toEqual(["B", "_", "a", "a-b", "a.b", "b"]);
});

test("sorting twice changes nothing, and the out-of-order key is named", () => {
	const text = '{"b":"1","a":"2"}';
	expect(firstOutOfOrder(text)).toBe("b");
	const once = sortCatalog(text);
	expect(sortCatalog(once)).toBe(once);
	expect(firstOutOfOrder(once)).toBeNull();
});

test("something that is not an object of texts is refused", () => {
	expect(() => sortCatalog("[]")).toThrow("one JSON object");
	expect(() => sortCatalog("null")).toThrow("one JSON object");
	expect(() => sortCatalog("{")).toThrow();
});

test("every language file in the repository is sorted by key", () => {
	for (const file of catalogFiles()) {
		const text = readFileSync(file, "utf8").replace(/\r\n/g, "\n");
		// If this fails: run `bun run locales:sort`.
		expect({ file, outOfOrder: firstOutOfOrder(text) }).toEqual({ file, outOfOrder: null });
		expect(sortCatalog(text)).toBe(text);
	}
});
