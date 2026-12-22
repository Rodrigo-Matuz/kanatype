import { expect, test } from "bun:test";
import { queryTerms } from "@/lib/core/search";
import type { CardRecord } from "./library";
import { cardHaystack, cardMatches, cardTags } from "./search";

const card = (over: Partial<CardRecord>): CardRecord =>
	({
		id: "1",
		deck: ["Japonês", "Lição 1"],
		front: "猫",
		answers: ["cat", "gato"],
		tags: ["vocab"],
		createdAt: 0,
		...over,
	}) as CardRecord;

const finds = (query: string, over: Partial<CardRecord> = {}, tag = "") => {
	const one = card(over);
	return cardMatches(one, cardHaystack(one), queryTerms(query), tag);
};

test("every word is looked for in the front, the answers, the folder and the labels", () => {
	for (const query of ["", "猫", "gato", "licao", "japonês 1", "#vocab", "vocab", "猫 cat"]) {
		expect(finds(query), query).toBe(true);
	}
	for (const query of ["dog", "猫 dog", "#food"]) expect(finds(query), query).toBe(false);
});

test("Japanese marks are kept: が is not か", () => {
	expect(finds("か", { front: "がっこう" })).toBe(false);
	expect(finds("が", { front: "がっこう" })).toBe(true);
});

test("the label filter combines with the words", () => {
	expect(finds("cat", {}, "vocab")).toBe(true);
	expect(finds("cat", {}, "food")).toBe(false);
	expect(cardTags([card({ tags: ["b", "a"] }), card({ tags: ["a"] })])).toEqual(["a", "b"]);
});
