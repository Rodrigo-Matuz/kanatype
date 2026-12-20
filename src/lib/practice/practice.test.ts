import { expect, test } from "bun:test";
import { normalizeAnswer } from "./practice";

test("answers ignore surrounding whitespace and case, but not wrong spelling", () => {
	expect(normalizeAnswer("  SHI  ")).toBe("shi");
	expect(normalizeAnswer("si")).not.toBe(normalizeAnswer("shi"));
});
