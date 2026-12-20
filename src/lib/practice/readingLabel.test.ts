import { expect, test } from "bun:test";
import { filterReferenceItems } from "@/pages/Table/Table";
import type { KanaItem } from "@/types";
import { isCorrectAnswer } from "../jlpt/answers";
import { choiceLabel } from "./choices";
import { readingAnswers, readingLabel } from "./readingLabel";

const ya: KanaItem = { type: "hiragana", kana: "ゃ", romaji: "small ya" };
const tsu: KanaItem = { type: "katakana", kana: "ッ", romaji: "small tsu" };
const ka: KanaItem = { type: "hiragana", kana: "か", romaji: "ka" };

test("a small kana is named in the learner's language, and other readings are untouched", () => {
	expect(readingLabel("small ya", "en")).toBe("small ya");
	expect(readingLabel("small ya", "pt-BR")).toBe("ya pequeno");
	expect(readingLabel("small tsu", "pt-BR")).toBe("tsu pequeno");
	expect(readingLabel("ka", "pt-BR")).toBe("ka");
	expect(readingLabel("shi", "en")).toBe("shi");
});

test("in Portuguese every natural way of saying it is accepted, and the English one still is", () => {
	expect(readingAnswers("small ya", "pt-BR").sort()).toEqual(
		["small ya", "ya pequeno", "pequeno ya", "ya pequena", "pequena ya", "ya minúsculo"].sort(),
	);
	expect(readingAnswers("small ya", "en")).toEqual(["small ya"]);
	expect(readingAnswers("ka", "pt-BR")).toEqual(["ka"]);
	for (const answer of ["ya pequeno", " Ya Pequeno ", "pequeno ya", "pequena YA", "small ya"]) {
		expect(isCorrectAnswer(answer, ya, "pt-BR"), answer).toBe(true);
	}
	expect(isCorrectAnswer("ya", ya, "pt-BR")).toBe(false);
	expect(isCorrectAnswer("yu pequeno", ya, "pt-BR")).toBe(false);
	expect(isCorrectAnswer("tsu pequeno", tsu, "pt-BR")).toBe(true);
	// English users are not given the Portuguese words.
	expect(isCorrectAnswer("ya pequeno", ya, "en")).toBe(false);
	expect(isCorrectAnswer("small ya", ya, "en")).toBe(true);
	// Plain kana stay strict in every language.
	expect(isCorrectAnswer("ka", ka, "pt-BR")).toBe(true);
	expect(isCorrectAnswer("ka pequeno", ka, "pt-BR")).toBe(false);
});

test("the options and the reference search use the same words", () => {
	expect(choiceLabel(ya, "pt-BR")).toBe("ya pequeno");
	expect(choiceLabel(ya, "en")).toBe("small ya");
	expect(choiceLabel(ka, "pt-BR")).toBe("ka");
	expect(filterReferenceItems([ya, tsu, ka], "pequeno", "pt-BR")).toEqual([ya, tsu]);
	expect(filterReferenceItems([ya, tsu, ka], "tsu pequeno", "pt-BR")).toEqual([tsu]);
	expect(filterReferenceItems([ya, tsu, ka], "small", "pt-BR")).toEqual([ya, tsu]);
	expect(filterReferenceItems([ya, tsu, ka], "pequeno", "en")).toEqual([]);
});
