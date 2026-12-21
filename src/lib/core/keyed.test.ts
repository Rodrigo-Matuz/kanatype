import { expect, test } from "bun:test";
import { keyed } from "./keyed";

test("an entry's key is what identifies it", () => {
	expect(keyed([{ n: "a" }, { n: "b" }], (e) => e.n).map((k) => k.key)).toEqual(["a", "b"]);
});

test("entries that share an identity get a count, so keys stay unique", () => {
	const keys = keyed(["x", "y", "x", "x"], (e) => e).map((k) => k.key);
	expect(keys).toEqual(["x", "y", "x#2", "x#3"]);
	expect(new Set(keys).size).toBe(keys.length);
});

test("a key stays with its entry when an unrelated one is removed", () => {
	const before = keyed(["x", "y", "z"], (e) => e);
	const after = keyed(["y", "z"], (e) => e);
	expect(after.map((k) => k.key)).toEqual([before[1].key, before[2].key]);
});

test("it keeps the entries themselves, in order, and handles an empty list", () => {
	const list = [{ n: 1 }, { n: 2 }];
	expect(keyed(list, (e) => String(e.n)).map((k) => k.entry)).toEqual(list);
	expect(keyed([], () => "")).toEqual([]);
});
