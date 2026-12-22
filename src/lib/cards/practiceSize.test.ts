import { expect, test } from "bun:test";
import { practiceTextSize } from "@/lib/core/preferences";
import { PRACTICE_SIZES, practiceScale, stepCardSize } from "./textSize";

test("the practice character has five steps from 70% to 150%, normal in the middle", () => {
	expect([...PRACTICE_SIZES]).toEqual([0.7, 0.85, 1, 1.25, 1.5]);
	expect(practiceScale(practiceTextSize.defaultValue)).toBe(1);
	expect(stepCardSize(4, 1)).toBe(4);
	expect(stepCardSize(0, -1)).toBe(0);
});

test("the chosen size is stored as one digit; normal stores nothing and junk reads as normal", () => {
	expect(practiceTextSize.key).toBe("kanatype-practice-size");
	expect(practiceTextSize.serialize(4)).toBe("4");
	expect(practiceTextSize.serialize(2)).toBeNull();
	expect(practiceTextSize.parse("0")).toBe(0);
	expect(practiceTextSize.parse("9")).toBe(2);
	expect(practiceTextSize.parse(null)).toBe(2);
});
