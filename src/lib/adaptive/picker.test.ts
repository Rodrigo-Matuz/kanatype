import { describe, expect, test } from "bun:test";
import { getDataByTypes } from "@/data";
import type { JapaneseItem } from "@/types";
import { promptKey } from "./keys";
import {
	type AdaptiveMode,
	type AnswerFormat,
	emptyProgress,
	type Progress,
	recordResult,
} from "./model";
import { type AdaptivePick, pickAdaptive, promptWeight } from "./picker";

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

/** Plays with a learner that fails `target` the first `failures` times it is shown, and nothing else. */
function playTarget(
	mode: AdaptiveMode,
	failures: number,
	seed: number,
	questions: number,
	nameMode = true,
) {
	const random = seeded(seed);
	const target = promptKey(hiragana[0]);
	let missesLeft = failures;
	let progress: Progress = emptyProgress();
	let previous: JapaneseItem | null = null;
	const asked: { key: string; wrong: boolean }[] = [];
	for (let index = 0; index < questions; index++) {
		const now = T0 + index * 8_000;
		// The target is the first question, so there is always a first miss to follow.
		const pick: AdaptivePick =
			index === 0
				? { item: hiragana[0], review: false }
				: nameMode
					? pickAdaptive(hiragana, progress, previous, now, random, mode)
					: pickAdaptive(hiragana, progress, previous, now, random);
		const key = promptKey(pick.item);
		const wrong = key === target && missesLeft > 0;
		if (wrong) missesLeft -= 1;
		progress = recordResult(
			progress,
			{
				key,
				format: "type",
				outcome: "correct",
				wrongAnswers: wrong ? ["?"] : [],
				hinted: false,
				review: pick.review,
				partners: [],
				at: now,
			},
			random,
			...(nameMode ? [mode] : []),
		);
		asked.push({ key, wrong });
		previous = pick.item;
	}
	return { asked, progress, target };
}

/**
 * Questions after the first miss of the target until it is shown again, or null when it is not
 * shown again within the run. The target is forced into the first question so every seed has a miss.
 */
function questionsUntilBack(mode: AdaptiveMode, seed: number) {
	const random = seeded(seed);
	const target = hiragana[0];
	let progress: Progress = emptyProgress();
	let previous: JapaneseItem | null = null;
	for (let index = 0; index < 14; index++) {
		const now = T0 + index * 8_000;
		const pick: AdaptivePick =
			index === 0
				? { item: target, review: false }
				: pickAdaptive(hiragana, progress, previous, now, random, mode);
		if (index > 0 && promptKey(pick.item) === promptKey(target)) return index;
		progress = recordResult(
			progress,
			{
				key: promptKey(pick.item),
				format: "type",
				outcome: "correct",
				wrongAnswers: index === 0 ? ["?"] : [],
				hinted: false,
				review: pick.review,
				partners: [],
				at: now,
			},
			random,
			mode,
		);
		previous = pick.item;
	}
	return null;
}

describe("aggressive practice", () => {
	const seeds = Array.from({ length: 60 }, (_, index) => index + 1);

	test("a miss is back within three questions far more often than in normal practice", () => {
		const back = (mode: AdaptiveMode) =>
			seeds.filter((seed) => {
				const at = questionsUntilBack(mode, seed);
				return at !== null && at <= 3;
			}).length;
		expect(back("aggressive")).toBeGreaterThanOrEqual(seeds.length * 0.85);
		expect(back("normal")).toBeLessThan(seeds.length * 0.5);
	});

	test("a miss can come straight back, as the very next question", () => {
		const next = seeds.filter((seed) => questionsUntilBack("aggressive", seed) === 1).length;
		expect(next).toBeGreaterThan(0);
		// It is a chance, not a rule: most of the time something else comes in between.
		expect(next).toBeLessThan(seeds.length);
	});

	test("it keeps coming back until it is answered right on the first try, then stops", () => {
		for (const seed of seeds) {
			const { asked, progress, target } = playTarget("aggressive", 3, seed, 40);
			const times = asked
				.map((entry, index) => (entry.key === target ? index : -1))
				.filter((i) => i >= 0);
			// Three misses and the first-try success after them, all close together at the start.
			expect(times.length).toBeGreaterThanOrEqual(4);
			const fourth = times[3];
			expect(fourth).toBeLessThan(20);
			expect(progress.prompts[target]?.dueAt ?? null).toBeNull();
			expect(asked.slice(0, fourth + 1).filter((entry) => entry.wrong)).toHaveLength(3);
		}
	});

	test("normal practice is what it was: the same picks with and without naming the mode", () => {
		for (const seed of [4, 8, 15]) {
			const named = playTarget("normal", 2, seed, 60, true).asked;
			const unnamed = playTarget("normal", 2, seed, 60, false).asked;
			expect(unnamed).toEqual(named);
		}
	});

	test("a prompt that is due is taken even if it is one of the last few, when the chance allows", () => {
		let progress = emptyProgress();
		const target = hiragana[0];
		progress = recordResult(
			progress,
			{
				key: promptKey(target),
				format: "type",
				outcome: "correct",
				wrongAnswers: ["?"],
				hinted: false,
				review: false,
				partners: [],
				at: T0,
			},
			() => 0,
			"aggressive",
		);
		// Gap 0: due now, and it was the previous question.
		expect(progress.prompts[promptKey(target)]?.dueAt).toBe(progress.counter);
		const taken = pickAdaptive(hiragana, progress, target, T0 + 1, () => 0, "aggressive");
		expect(promptKey(taken.item)).toBe(promptKey(target));
		expect(taken.review).toBe(true);
		// The chance is not 100%: with a high draw it takes the weighted draw, which skips the previous one.
		const skipped = pickAdaptive(hiragana, progress, target, T0 + 1, () => 0.95, "aggressive");
		expect(promptKey(skipped.item)).not.toBe(promptKey(target));
	});

	test("the weak are weighted harder than in normal practice", () => {
		let progress = emptyProgress();
		const item = hiragana[0];
		for (let index = 0; index < 4; index++) {
			progress = recordResult(
				progress,
				{
					key: promptKey(item),
					format: "type",
					outcome: "skipped",
					wrongAnswers: [],
					hinted: false,
					review: false,
					partners: [],
					at: T0 + index,
				},
				() => 0.5,
				"normal",
			);
		}
		// Not in relearning in this state (cleared by the skipped-through steps), so the weight shows.
		const stats = progress.prompts[promptKey(item)];
		if (stats) stats.dueAt = null;
		const normal = promptWeight(item, progress, T0 + 10, "normal");
		const aggressive = promptWeight(item, progress, T0 + 10, "aggressive");
		expect(aggressive).toBeGreaterThan(normal);
		expect(aggressive).toBeLessThanOrEqual(7);
		expect(normal).toBeLessThanOrEqual(4);
	});
});
