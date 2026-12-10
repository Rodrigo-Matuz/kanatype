import { describe, expect, test } from "bun:test";
import { getPairs } from "@/data/pairs";
import { promptKey, scriptCredits } from "./keys";
import {
	type AnswerFormat,
	emptyProgress,
	PAIR_CREDIT,
	PRIOR_RECALL,
	PRIOR_RECOGNIZE,
	type QuestionResult,
	recordResult,
} from "./model";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1);
const half = () => 0.5;

const pair = getPairs().find((item) => item.hiragana === "あ");
if (!pair) throw new Error("Missing あ");
const credits = scriptCredits(pair);

function answer(
	format: AnswerFormat,
	outcome: QuestionResult["outcome"] = "correct",
	extra: Partial<QuestionResult> = {},
	key = promptKey(pair as never),
): QuestionResult {
	return {
		key,
		format,
		outcome,
		wrongAnswers: [],
		hinted: false,
		review: false,
		partners: [],
		at: T0,
		shownAs: "pair",
		credits,
		...extra,
	};
}

describe("a pair answer", () => {
	test("credits both scripts, at the pair weight", () => {
		expect(credits).toEqual([
			{ key: "hiragana:あ", weight: PAIR_CREDIT },
			{ key: "katakana:ア", weight: PAIR_CREDIT },
		]);
		expect(PAIR_CREDIT).toBeGreaterThan(0);
		expect(PAIR_CREDIT).toBeLessThan(0.6);
	});

	test("a typed first-try success moves each script part of the way the pair moved", () => {
		const progress = recordResult(emptyProgress(), answer("type"), half);
		const pairStats = progress.prompts["pair:あ"];
		for (const key of ["hiragana:あ", "katakana:ア"]) {
			const stats = progress.prompts[key];
			expect(stats.recall).toBeCloseTo(
				PRIOR_RECALL + PAIR_CREDIT * (pairStats.recall - PRIOR_RECALL),
				10,
			);
			expect(stats.recognize).toBeCloseTo(
				PRIOR_RECOGNIZE + PAIR_CREDIT * (pairStats.recognize - PRIOR_RECOGNIZE),
				10,
			);
			expect(stats.recall).toBeGreaterThan(PRIOR_RECALL);
			expect(stats.recall).toBeLessThan(pairStats.recall);
			expect(stats.stability).toBeCloseTo(PAIR_CREDIT * pairStats.stability, 10);
		}
	});

	test("it is one question: one tick of the counter, one recent entry, no counters on the scripts", () => {
		const progress = recordResult(emptyProgress(), answer("type"), half);
		expect(progress.counter).toBe(1);
		expect(progress.recent.map((entry) => entry.key)).toEqual(["pair:あ"]);
		for (const key of ["hiragana:あ", "katakana:ア"]) {
			expect(progress.prompts[key].seen).toBe(0);
			expect(progress.prompts[key].lapses).toBe(0);
			expect(progress.prompts[key].dueAt).toBeNull();
		}
		expect(progress.prompts["pair:あ"].seen).toBe(1);
	});

	test("a single-script answer counts for more than the same pair answer does", () => {
		const alone = recordResult(
			emptyProgress(),
			answer("type", "correct", { credits: [] }, "hiragana:あ"),
			half,
		);
		const viaPair = recordResult(emptyProgress(), answer("type"), half);
		const gain = (progress: typeof alone) =>
			progress.prompts["hiragana:あ"].recall - PRIOR_RECALL;
		expect(gain(alone)).toBeGreaterThan(gain(viaPair));
		expect(gain(viaPair)).toBeGreaterThan(0);
	});

	test("a grid pick on a pair credits recognition only, never recall", () => {
		for (const format of ["choice-4", "choice-9"] as const) {
			const progress = recordResult(emptyProgress(), answer(format), half);
			for (const key of ["hiragana:あ", "katakana:ア"]) {
				expect(progress.prompts[key].recall).toBe(PRIOR_RECALL);
				expect(progress.prompts[key].recognize).toBeGreaterThan(PRIOR_RECOGNIZE);
			}
		}
	});

	test("a wrong answer, a hint or a skip count against both scripts, but less than against a script asked alone", () => {
		const known = [0, 1].reduce(
			(progress, i) =>
				recordResult(progress, answer("type", "correct", { at: T0 + i }), half),
			emptyProgress(),
		);
		const failures: Partial<QuestionResult>[] = [{ wrongAnswers: ["ka"] }, { hinted: true }];
		for (const failure of failures) {
			const after = recordResult(
				known,
				answer("type", "correct", { ...failure, at: T0 + 100 }),
				half,
			);
			for (const key of ["hiragana:あ", "katakana:ア"]) {
				const asked = recordResult(
					known,
					answer("type", "correct", { ...failure, credits: [], at: T0 + 100 }, key),
					half,
				);
				const drop = known.prompts[key].recall - after.prompts[key].recall;
				const fullDrop = known.prompts[key].recall - asked.prompts[key].recall;
				expect(drop).toBeGreaterThan(0);
				expect(drop).toBeLessThan(fullDrop);
				// A script that was only credited gets no lapse, relearning step or confusion.
				expect(after.prompts[key].lapses).toBe(known.prompts[key].lapses);
				expect(after.prompts[key].dueAt).toBe(known.prompts[key].dueAt);
				expect(after.prompts[key].confusions).toEqual({});
			}
			expect(after.prompts["pair:あ"].lapses).toBe(1);
		}
		const skipped = recordResult(known, answer("type", "skipped", { at: T0 + 100 }), half);
		expect(skipped.prompts["hiragana:あ"].recall).toBeLessThan(
			known.prompts["hiragana:あ"].recall,
		);
	});

	test("an abandoned question with no attempt credits nothing", () => {
		const progress = recordResult(emptyProgress(), answer("type", "abandoned"), half);
		expect(Object.keys(progress.prompts)).toEqual(["pair:あ"]);
	});

	test("forgetting since the script was last seen is applied before the credit", () => {
		const first = recordResult(
			emptyProgress(),
			answer("type", "correct", { credits: [] }, "hiragana:あ"),
			half,
		);
		const later = recordResult(first, answer("type", "correct", { at: T0 + 60 * DAY }), half);
		const stats = later.prompts["hiragana:あ"];
		expect(stats.lastSeenAt).toBe(T0 + 60 * DAY);
		// Two months on, the earlier recall had faded; the credit does not restore it.
		expect(stats.recall).toBeLessThan(first.prompts["hiragana:あ"].recall + 0.2);
		expect(stats.seen).toBe(1);
	});

	test("answers for other kinds of prompt have no credits", () => {
		const hira = { type: "hiragana", kana: "あ", romaji: "a" } as const;
		expect(scriptCredits(hira)).toEqual([]);
	});
});
