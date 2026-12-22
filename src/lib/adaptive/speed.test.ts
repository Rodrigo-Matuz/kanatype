import { expect, test } from "bun:test";
import { pairTimes } from "../results/pairTimes";
import {
	emptyProgress,
	type Progress,
	parseProgress,
	type QuestionResult,
	recordResult,
} from "./model";
import { promptWeight } from "./picker";
import { AFK_MS, addTime, isSlow, SPEED_MIN_SAMPLES } from "./speed";

const answer = (ms: number, over: Partial<QuestionResult> = {}): QuestionResult => ({
	key: "pair:あ",
	format: "type",
	outcome: "correct",
	wrongAnswers: [],
	hinted: false,
	review: false,
	partners: [],
	at: 1_000_000,
	timed: true,
	responseMs: ms,
	...over,
});

/** Progress after `count` two-second answers to another pair: the learner's usual speed. */
function usual(count = SPEED_MIN_SAMPLES): Progress {
	let progress = emptyProgress();
	for (let i = 0; i < count; i++)
		progress = recordResult(progress, answer(2000, { key: "pair:い" }));
	return progress;
}

test("slow is judged against the learner's own average, after enough answers, with a floor", () => {
	const average = { count: SPEED_MIN_SAMPLES, avgMs: 2000 };
	expect(isSlow(3100, average)).toBe(true);
	expect(isSlow(2900, average)).toBe(false);
	// Half as much again, but only 400 ms: too small to matter.
	expect(isSlow(1200, { count: 9, avgMs: 800 })).toBe(false);
	expect(isSlow(30_000, { count: SPEED_MIN_SAMPLES - 1, avgMs: 2000 })).toBe(false);
	expect(addTime(addTime(undefined, 1000), 2000)).toEqual({ count: 2, avgMs: 1500 });
});

test("a slow right answer marks the pair without lowering what is known", () => {
	const before = usual();
	const slow = recordResult(before, answer(6000));
	const fast = recordResult(before, answer(2000));
	expect(slow.prompts["pair:あ"].slow).toBe(true);
	expect(fast.prompts["pair:あ"].slow).toBe(false);
	expect(slow.prompts["pair:あ"].recall).toBe(fast.prompts["pair:あ"].recall);
	expect(slow.prompts["pair:あ"].dueAt).toBe(fast.prompts["pair:あ"].dueAt);
	// A later quick answer clears the mark.
	expect(recordResult(slow, answer(2000)).prompts["pair:あ"].slow).toBe(false);
});

test("nothing is timed with tracking off, after a miss, past a minute, or outside pairs", () => {
	for (const result of [
		answer(3000, { timed: false }),
		answer(3000, { wrongAnswers: ["i"] }),
		answer(3000, { hinted: true }),
		answer(AFK_MS + 1),
		answer(3000, { key: "hiragana:あ" }),
	]) {
		const progress = recordResult(emptyProgress(), result);
		expect(progress.speed).toBeUndefined();
		expect(progress.prompts[result.key].speed).toBeUndefined();
	}
});

test("a slow pair is drawn more often only while tracking is on", () => {
	let progress = usual();
	for (let i = 0; i < 4; i++) progress = recordResult(progress, answer(1800));
	progress = recordResult(progress, answer(9000));
	const item = { type: "pair", hiragana: "あ", katakana: "ア", romaji: "a" } as const;
	const off = promptWeight(item, progress, 1_000_000, "normal", false);
	const on = promptWeight(item, progress, 1_000_000, "normal", true);
	expect(on).toBe(4);
	expect(off).toBeLessThan(2);
});

test("times survive saving and loading, junk is dropped, and Results lists the slowest first", () => {
	let progress = recordResult(usual(), answer(6000));
	progress = parseProgress(JSON.parse(JSON.stringify(progress)));
	expect(progress.speed?.type?.count).toBe(SPEED_MIN_SAMPLES + 1);
	expect(progress.prompts["pair:あ"].slow).toBe(true);
	expect(pairTimes(progress).map((row) => [row.hiragana, row.katakana, row.avgMs])).toEqual([
		["あ", "ア", 6000],
		["い", "イ", 2000],
	]);
	const junk = parseProgress({ ...progress, speed: { type: { count: -1, avgMs: "x" } } });
	expect(junk.speed).toBeUndefined();
});
