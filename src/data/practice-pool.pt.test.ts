import { expect, test } from "bun:test";
import type { JLPTLevel } from "@/lib/jlpt/filter";
import curriculum from "./jlpt/curriculum.json";
import ptMeanings from "./jlpt/pt-meanings.json";
import { getPracticePool } from "./practice-pool";

const translated = ptMeanings as Record<string, string[]>;
const kanjiPerLevel = (portugueseOnly: boolean) =>
	Object.fromEntries(
		([5, 4, 3, 2, 1] as const).map((level) => [
			level,
			curriculum.filter(
				(item) =>
					item.jlptLevel === level && (!portugueseOnly || translated[item.kanji]?.length),
			).length,
		]),
	) as Record<JLPTLevel, number>;

test("excludes untranslated Portuguese meaning prompts only (kana unchanged)", () => {
	for (const language of ["en", "pt-BR"] as const) {
		// Portuguese drops only the kanji without a Portuguese gloss.
		const counts = kanjiPerLevel(language === "pt-BR");
		if (language === "en") expect(counts).toEqual({ 5: 79, 4: 166, 3: 367, 2: 367, 1: 1232 });
		let cumulative = 0;
		for (const level of [5, 4, 3, 2, 1] as const) {
			const exact = getPracticePool(["kanji"], { level, scope: "exact" }, language);
			expect(exact).toHaveLength(counts[level]);
			cumulative += counts[level];
			expect(getPracticePool(["kanji"], { level, scope: "through" }, language)).toHaveLength(
				cumulative,
			);
		}
	}
	expect(
		getPracticePool(
			["hiragana", "katakana", "kanji"],
			{ level: 5, scope: "exact" },
			"pt-BR",
		).filter((item) => item.type !== "kanji"),
	).toHaveLength(
		getPracticePool(["hiragana", "katakana"], { level: 5, scope: "exact" }, "pt-BR").length,
	);
});
