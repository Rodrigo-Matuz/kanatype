import { expect, test } from "bun:test";
import { foldForSearch, queryTerms, textMatches } from "./search";

test("case, width and Latin accents are ignored", () => {
	expect(foldForSearch("Café ÉCOLE")).toBe("cafe ecole");
	expect(foldForSearch("ＡＢＣ")).toBe("abc");
	expect(textMatches("Poema", "A vida é bela", queryTerms("VIDA e BELA"))).toBe(true);
	expect(textMatches("Poema", "A vida é bela", queryTerms("ebela"))).toBe(false);
});

test("Japanese marks are kept: が does not find か, ぱ does not find は", () => {
	expect(textMatches("", "がっこう", queryTerms("か"))).toBe(false);
	expect(textMatches("", "はな", queryTerms("ぱ"))).toBe(false);
	expect(textMatches("", "がっこう", queryTerms("がっ"))).toBe(true);
});

test("every word has to be found, in the title or the text", () => {
	expect(textMatches("Haiku", "古池や 蛙飛び込む", queryTerms("haiku 蛙"))).toBe(true);
	expect(textMatches("Haiku", "古池や 蛙飛び込む", queryTerms("haiku 猫"))).toBe(false);
});

test("an empty query has no terms and matches everything", () => {
	expect(queryTerms("   ")).toEqual([]);
	expect(textMatches("a", "b", [])).toBe(true);
});
