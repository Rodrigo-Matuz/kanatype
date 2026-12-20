import { describe, expect, test } from "bun:test";
import { getDataByTypes } from "@/data";
import { curriculumKanji } from "@/data/practice-pool";
import { answerOwners, promptKey } from "./keys";
import {
	AGGRESSIVE_RETRY_GAPS,
	type AnswerFormat,
	currentKnowledge,
	emptyProgress,
	need,
	PRIOR_RECALL,
	type Progress,
	parseProgress,
	type QuestionResult,
	recordResult,
} from "./model";
import { createProgressSaver, type ProgressStore } from "./storage";

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 0, 1);
const half = () => 0.5; // jitter 0

function result(
	key: string,
	format: AnswerFormat,
	outcome: QuestionResult["outcome"] = "correct",
	extra: Partial<QuestionResult> = {},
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
		...extra,
	};
}

function play(progress: Progress, results: QuestionResult[]) {
	return results.reduce((state, next) => recordResult(state, next, half), progress);
}

describe("recognition is not recall", () => {
	test("any number of correct grid picks never raises recall", () => {
		for (const format of ["choice-4", "choice-9"] as const) {
			const progress = play(
				emptyProgress(),
				Array.from({ length: 50 }, (_, i) =>
					result("hiragana:あ", format, "correct", { at: T0 + i }),
				),
			);
			const stats = progress.prompts["hiragana:あ"];
			expect(stats.recall).toBe(PRIOR_RECALL);
			expect(stats.recognize).toBeGreaterThan(0.9);
			expect(stats.stability).toBe(0);
		}
	});

	test("a 3×3 pick is stronger evidence than a 2×2 pick, and typing is the strongest", () => {
		const after = (format: AnswerFormat) =>
			play(emptyProgress(), [result("k", format)]).prompts.k;
		expect(after("choice-9").recognize).toBeGreaterThan(after("choice-4").recognize);
		expect(after("type").recall).toBeGreaterThan(after("choice-9").recall);
		expect(after("type").recognize).toBeGreaterThanOrEqual(after("type").recall);
	});

	test("a wrong pick lowers both estimates and caps recall at recognition", () => {
		const known = play(
			emptyProgress(),
			Array.from({ length: 6 }, (_, i) => result("k", "type", "correct", { at: T0 + i })),
		);
		const failed = recordResult(
			known,
			result("k", "choice-4", "correct", { wrongAnswers: ["ka"], at: T0 + 10 }),
			half,
		).prompts.k;
		expect(failed.recall).toBeLessThan(known.prompts.k.recall);
		expect(failed.recall).toBeLessThanOrEqual(failed.recognize);
		expect(failed.lapses).toBe(1);
	});
});

describe("relearning and spacing", () => {
	test("a first-try failure comes back after 4, then 10, then 25 questions", () => {
		let progress = recordResult(
			emptyProgress(),
			result("k", "type", "correct", { wrongAnswers: ["x"] }),
			half,
		);
		expect(progress.prompts.k.dueAt).toBe(progress.counter + 4);
		progress = recordResult(progress, result("k", "type"), half);
		expect(progress.prompts.k.dueAt).toBe(progress.counter + 10);
		progress = recordResult(progress, result("k", "type"), half);
		expect(progress.prompts.k.dueAt).toBe(progress.counter + 25);
		progress = recordResult(progress, result("k", "type"), half);
		expect(progress.prompts.k.dueAt).toBeNull();
	});

	test("hints and skips are failures; abandoning without an attempt is not evidence", () => {
		const hinted = play(emptyProgress(), [result("k", "type", "correct", { hinted: true })]);
		expect(hinted.prompts.k.lapses).toBe(1);
		const skipped = play(emptyProgress(), [result("k", "choice-4", "skipped")]);
		expect(skipped.prompts.k.lapses).toBe(1);
		const left = play(emptyProgress(), [result("k", "type", "abandoned")]);
		expect(left.prompts.k).toMatchObject({ lapses: 0, recall: PRIOR_RECALL, seen: 1 });
		expect(left.recent[left.recent.length - 1]?.firstTry).toBeNull();
	});

	test("stability starts at 1 day, grows only with spaced typed recall, shrinks on lapses", () => {
		let progress = play(emptyProgress(), [result("k", "type")]);
		expect(progress.prompts.k.stability).toBe(1);
		progress = play(progress, [result("k", "type", "correct", { at: T0 + 60_000 })]);
		expect(progress.prompts.k.stability).toBe(1);
		progress = play(progress, [result("k", "type", "correct", { at: T0 + 2 * DAY })]);
		const grown = progress.prompts.k.stability;
		expect(grown).toBeGreaterThan(2);
		progress = play(progress, [
			result("k", "type", "correct", { wrongAnswers: ["x"], at: T0 + 3 * DAY }),
		]);
		expect(progress.prompts.k.stability).toBeLessThan(grown);
	});

	test("recall fades between sessions and need rises with it", () => {
		const progress = play(
			emptyProgress(),
			Array.from({ length: 5 }, (_, i) => result("k", "type", "correct", { at: T0 + i })),
		);
		const stats = progress.prompts.k;
		const fresh = currentKnowledge(stats, T0 + 10).recall;
		const month = currentKnowledge(stats, T0 + 30 * DAY).recall;
		expect(month).toBeLessThan(fresh * 0.6);
		expect(need(stats, T0 + 30 * DAY)).toBeGreaterThan(need(stats, T0 + 10));
	});
});

describe("contrast partners and confusions", () => {
	test("wrong answers are kept as confusions and partners are scheduled once", () => {
		const progress = play(emptyProgress(), [
			result("hiragana:め", "type", "correct", {
				wrongAnswers: ["nu", "Nu"],
				partners: ["hiragana:ぬ", "hiragana:ぬ"],
			}),
		]);
		expect(progress.prompts["hiragana:め"].confusions).toEqual({ nu: 2 });
		expect(progress.contrast).toEqual([{ key: "hiragana:ぬ", dueAt: 1 + 2 + 1 }]);
	});

	test("answerOwners finds the prompt a wrong answer belongs to", () => {
		const hiragana = getDataByTypes(["hiragana"]);
		const me = hiragana.find((item) => item.kana === "め");
		if (!me) throw new Error("Missing め");
		expect(answerOwners("nu", me, hiragana, "en")).toEqual(["hiragana:ぬ"]);
		expect(answerOwners("zzz", me, hiragana, "en")).toEqual([]);
		const end = curriculumKanji.find((item) => item.kanji === "未");
		if (!end) throw new Error("Missing 未");
		expect(answerOwners("end", end, curriculumKanji, "en")).toContain(
			promptKey(curriculumKanji.find((item) => item.kanji === "末") ?? end),
		);
	});

	test("recent history is capped and records first-try results", () => {
		const progress = play(
			emptyProgress(),
			Array.from({ length: 30 }, (_, i) => result(`k${i}`, "type")),
		);
		expect(progress.recent).toHaveLength(20);
		expect(progress.recent[progress.recent.length - 1]).toEqual({
			key: "k29",
			firstTry: true,
			review: false,
		});
		expect(progress.counter).toBe(30);
	});
});

describe("persistence", () => {
	test("progress round-trips through JSON and rejects malformed data", () => {
		const progress = play(emptyProgress(), [
			result("k", "type", "correct", { wrongAnswers: ["x"], partners: ["p"] }),
		]);
		expect(parseProgress(JSON.parse(JSON.stringify(progress)))).toEqual(progress);
		expect(parseProgress(null)).toEqual(emptyProgress());
		expect(parseProgress({ version: 2 })).toEqual(emptyProgress());
		const corrupt = parseProgress({
			version: 1,
			counter: "x",
			prompts: { good: progress.prompts.k, bad: { recall: "high" } },
			recent: [{ key: 1 }],
		});
		expect(Object.keys(corrupt.prompts)).toEqual(["good"]);
		expect(corrupt.counter).toBe(0);
		expect(corrupt.recent).toEqual([]);
	});

	test("the saver debounces writes, flushes on demand and can be cancelled", async () => {
		const writes: Progress[] = [];
		const store: ProgressStore = {
			load: emptyProgress,
			save: (progress) => writes.push(progress),
			clear: () => {},
		};
		const saver = createProgressSaver(store, 20);
		const one = play(emptyProgress(), [result("a", "type")]);
		const two = play(one, [result("b", "type")]);
		saver.schedule(one);
		saver.schedule(two);
		await new Promise((resolve) => setTimeout(resolve, 40));
		expect(writes).toEqual([two]);
		saver.schedule(one);
		saver.cancel();
		saver.flush();
		expect(writes).toHaveLength(1);
		saver.schedule(one);
		saver.dispose();
		expect(writes).toEqual([two, one]);
	});
});

describe("aggressive relearning", () => {
	const miss = (random: () => number, mode: "normal" | "aggressive") =>
		recordResult(
			emptyProgress(),
			result("k", "type", "correct", { wrongAnswers: ["x"] }),
			random,
			mode,
		);

	test("a miss is due at once or within two questions, never later", () => {
		// The gap is drawn from [0, 0, 1, 2].
		for (const [draw, gap] of [
			[0, 0],
			[0.3, 0],
			[0.6, 1],
			[0.99, 2],
		] as const) {
			const progress = miss(() => draw, "aggressive");
			expect(progress.prompts.k.dueAt).toBe(progress.counter + gap);
			expect(progress.prompts.k.step).toBe(0);
		}
		expect(AGGRESSIVE_RETRY_GAPS).toEqual([0, 0, 1, 2]);
	});

	test("normal practice still waits several questions", () => {
		const progress = miss(half, "normal");
		expect(progress.prompts.k.dueAt).toBe(progress.counter + 4);
		expect(miss(half, "normal")).toEqual(
			recordResult(
				emptyProgress(),
				result("k", "type", "correct", { wrongAnswers: ["x"] }),
				half,
			),
		);
	});

	test("it stays due after every further miss, with no leech slowdown", () => {
		let progress = emptyProgress();
		for (let index = 0; index < 8; index++) {
			progress = recordResult(
				progress,
				result("k", "type", "correct", { wrongAnswers: ["x"], at: T0 + index }),
				() => 0,
				"aggressive",
			);
			expect(progress.prompts.k.dueAt).toBe(progress.counter);
		}
		expect(progress.prompts.k.lapses).toBe(8);
	});

	test("one first-try success ends it; normal practice would still have steps to climb", () => {
		const missed = miss(() => 0, "aggressive");
		const fixed = recordResult(
			missed,
			result("k", "type", "correct", { at: T0 + 1 }),
			() => 0,
			"aggressive",
		);
		expect(fixed.prompts.k.dueAt).toBeNull();
		expect(fixed.prompts.k.step).toBe(0);
		const slow = recordResult(
			miss(half, "normal"),
			result("k", "type", "correct", { at: T0 + 1 }),
			half,
			"normal",
		);
		expect(slow.prompts.k.dueAt).not.toBeNull();
	});

	test("a wrong pick between two look-alikes puts the other one up sooner", () => {
		const partners = (mode: "normal" | "aggressive") =>
			recordResult(
				emptyProgress(),
				result("k", "choice-4", "correct", { wrongAnswers: ["x"], partners: ["p"] }),
				() => 0.99,
				mode,
			).contrast[0].dueAt;
		expect(partners("aggressive")).toBe(1 + 1 + 1);
		expect(partners("normal")).toBe(1 + 2 + 2);
	});
});
