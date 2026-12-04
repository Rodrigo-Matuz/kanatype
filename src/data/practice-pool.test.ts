import { expect, test } from "bun:test";
import type { JLPTLevel } from "@/lib/jlpt/filter";
import { getPracticePool } from "./practice-pool";

test("all five exact levels and every cumulative boundary match bundled coverage", () => {
	const counts: Record<JLPTLevel, number> = { 5: 79, 4: 166, 3: 367, 2: 367, 1: 1232 };
	let cumulative = 0;
	for (const level of [5, 4, 3, 2, 1] as const) {
		const exact = getPracticePool(["kanji"], { level, scope: "exact" });
		expect(exact).toHaveLength(counts[level]);
		expect(
			exact.every(
				(item) =>
					item.type === "kanji" &&
					item.question === "meaning" &&
					item.jlptLevel === level,
			),
		).toBe(true);
		cumulative += counts[level];
		expect(getPracticePool(["kanji"], { level, scope: "through" })).toHaveLength(cumulative);
	}
});

test("keeps kana independent and filters all bundled kanji by introduction level", () => {
	const n5 = getPracticePool(["hiragana", "kanji"], {
		level: 5,
		scope: "exact",
	});
	expect(n5.filter((item) => item.type === "kanji")).toHaveLength(79);
	expect(n5.some((item) => item.type === "hiragana")).toBe(true);
	expect(getPracticePool(["kanji"], { level: 3, scope: "through" })).toHaveLength(612);
	expect(getPracticePool(["kanji"], { level: 1, scope: "exact" })).toHaveLength(1232);
});

test("kanji practice only asks JLPT-aligned meaning questions", () => {
	const pool = getPracticePool(["kanji"], { level: 1, scope: "through" });
	expect(pool).toHaveLength(2211);
	expect(pool.every((item) => item.type === "kanji" && item.question === "meaning")).toBe(true);
});
