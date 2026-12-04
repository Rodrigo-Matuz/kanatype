import { describe, expect, test } from "bun:test";
import { getDataByTypes } from "@/data";
import type { JapaneseItem } from "@/types";
import { promptKey } from "./keys";
import { type AnswerFormat, emptyProgress, type Progress, recordResult } from "./model";
import { pickAdaptive, promptWeight } from "./picker";

/** Deterministic PRNG so simulations reproduce. */
function seeded(seed: number) {
	let state = seed;
	return () => {
		state = (state * 1664525 + 1013904223) % 2 ** 32;
		return state / 2 ** 32;
	};
}

const hiragana = getDataByTypes(["hiragana"]);
const T0 = Date.UTC(2026, 0, 1);

type Learner = (item: JapaneseItem, random: () => number) => { wrong: string[] };

/** Plays `questions` prompts with a simulated learner; returns the sequence and final progress. */
function simulate(
	learner: Learner,
	questions: number,
	seed: number,
	format: AnswerFormat = "type",
	pool: readonly JapaneseItem[] = hiragana,
) {
	const random = seeded(seed);
	let progress: Progress = emptyProgress();
	let previous: JapaneseItem | null = null;
	const sequence: { key: string; review: boolean }[] = [];
	for (let index = 0; index < questions; index++) {
		const now = T0 + index * 8_000;
		const pick = pickAdaptive(pool, progress, previous, now, random);
		const { wrong } = learner(pick.item, random);
		progress = recordResult(
			progress,
			{
				key: promptKey(pick.item),
				format,
				outcome: "correct",
				wrongAnswers: wrong,
				hinted: false,
				review: pick.review,
				partners: [],
				at: now,
			},
			random,
		);
		sequence.push({ key: promptKey(pick.item), review: pick.review });
		previous = pick.item;
	}
	return { sequence, progress };
}

const trouble = new Set(["hiragana:ぬ", "hiragana:め", "hiragana:ね", "hiragana:れ"]);
const strugglesWithLookalikes: Learner = (item) => ({
	wrong: trouble.has(promptKey(item)) ? ["?"] : [],
});
const perfect: Learner = () => ({ wrong: [] });

function counts(sequence: { key: string }[]) {
	const map = new Map<string, number>();
	for (const { key } of sequence) map.set(key, (map.get(key) ?? 0) + 1);
	return map;
}

describe("adaptive picker (simulated learners)", () => {
	test("prompts the learner keeps missing come back at least twice as often", () => {
		for (const seed of [1, 2, 3]) {
			const { sequence } = simulate(strugglesWithLookalikes, 900, seed);
			const seen = counts(sequence);
			const troubleMean =
				[...trouble].reduce((sum, key) => sum + (seen.get(key) ?? 0), 0) / 4;
			const others = [...seen].filter(([key]) => !trouble.has(key));
			const otherMean =
				others.reduce((sum, [, count]) => sum + count, 0) /
				(hiragana.length - trouble.size);
			expect(troubleMean).toBeGreaterThan(2 * otherMean);
		}
	});

	test("even prompts that are always missed stay under a quarter of all questions", () => {
		for (const seed of [1, 2, 3]) {
			const { sequence } = simulate(strugglesWithLookalikes, 900, seed);
			const share =
				sequence.filter((entry) => trouble.has(entry.key)).length / sequence.length;
			expect(share).toBeLessThan(0.25);
		}
	});

	test("never repeats a prompt within 3 questions", () => {
		const { sequence } = simulate(strugglesWithLookalikes, 900, 7);
		for (let index = 1; index < sequence.length; index++) {
			const window = sequence.slice(Math.max(0, index - 3), index).map((entry) => entry.key);
			expect(window).not.toContain(sequence[index].key);
		}
	});

	test("review picks stay a minority and never come twice in a row", () => {
		const { sequence } = simulate(strugglesWithLookalikes, 900, 11);
		const reviews = sequence.filter((entry) => entry.review).length;
		expect(reviews).toBeGreaterThan(0);
		expect(reviews / sequence.length).toBeLessThanOrEqual(0.35);
		for (let index = 1; index < sequence.length; index++) {
			expect(sequence[index].review && sequence[index - 1].review).toBe(false);
		}
	});

	test("a learner who misses most prompts gets fewer reviews (pacing)", () => {
		const struggling: Learner = (_item, random) => ({ wrong: random() < 0.5 ? ["?"] : [] });
		const { sequence } = simulate(struggling, 600, 5);
		const reviews = sequence.slice(100).filter((entry) => entry.review).length;
		expect(reviews / 500).toBeLessThanOrEqual(0.2);
	});

	test("perfect play converges towards an even spread across the pool", () => {
		const { sequence } = simulate(perfect, 1600, 3);
		const seen = counts(sequence);
		expect(seen.size).toBe(hiragana.length);
		const mean = sequence.length / hiragana.length;
		expect(Math.max(...seen.values())).toBeLessThan(2.5 * mean);
		expect(Math.min(...seen.values())).toBeGreaterThan(mean / 4);
	});

	test("grid-only success keeps prompts weighted as not yet recalled", () => {
		const { progress } = simulate(perfect, 600, 9, "choice-4");
		const typed = simulate(perfect, 600, 9, "type").progress;
		const average = (state: Progress) =>
			hiragana.reduce((sum, item) => sum + promptWeight(item, state, T0 + 600 * 8_000), 0) /
			hiragana.length;
		expect(average(progress)).toBeGreaterThan(average(typed) + 0.5);
	});

	test("does not repeat the previous character, even from a freshly mapped pool", () => {
		const items: JapaneseItem[] = [
			{ type: "hiragana", kana: "あ", romaji: "a" },
			{ type: "hiragana", kana: "い", romaji: "i" },
			{ type: "katakana", kana: "ウ", romaji: "u" },
		];
		const copied = items.map((item) => ({ ...item }));
		for (const value of [0, 0.5, 0.99]) {
			const { item } = pickAdaptive(copied, emptyProgress(), items[0], T0, () => value);
			expect(promptKey(item)).not.toBe("hiragana:あ");
		}
	});

	test("uses only the active pool and handles tiny pools", () => {
		const pool = hiragana.slice(0, 2);
		const { sequence } = simulate(strugglesWithLookalikes, 50, 4, "type", pool);
		expect(new Set(sequence.map((entry) => entry.key))).toEqual(new Set(pool.map(promptKey)));
		expect(pickAdaptive([hiragana[0]], emptyProgress(), hiragana[0], T0).item).toBe(
			hiragana[0],
		);
	});
});
