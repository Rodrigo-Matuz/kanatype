import type { CardReviewResult } from "@/lib/storage/cardReviewLog";
import type { ChallengeResult } from "@/lib/storage/challengeLog";
import type { CharacterTotals, UsageTotals } from "@/lib/storage/learningStore";
import { accuracyOf, MIN_SAMPLE, sumTotals, wilson } from "./stats";

/**
 * Insights are plain rules over the totals: each one has a minimum sample and says nothing below
 * it. They return data, not text, so the page can translate and format them.
 */
export const MIN_COMPARE = 50;
/**
 * How many times the same wrong answer must be given for the same prompt before it is reported as
 * a confusion.
 */
export const MIN_CONFUSION = 3;
/**
 * Answers needed both in a kana row and in the rest of the kana before the row is compared with
 * them.
 */
export const MIN_ROW = 30;
/** A change in average recognition time smaller than this share is not reported. */
export const SPEED_CHANGE = 0.2;
/** The most insights of one kind that a rule returns. */
export const MAX_PER_KIND = 3;

/**
 * One attempt that had wrong answers: the prompt it was for and the wrong answers given (a few, as
 * the attempt log keeps them). Read from the history database.
 */
export type Mistake = { promptKey: string; labels: string[] };

/**
 * One finding for the Results page. Plain data with a `kind` and the numbers behind it; the page
 * turns it into text.
 */
export type Insight =
	| { kind: "confusion"; promptKey: string; answer: string; count: number }
	| { kind: "row"; row: string; rowAccuracy: number; restAccuracy: number }
	| { kind: "improved"; promptKey: string; before: number; after: number }
	| { kind: "accuracy"; direction: "up" | "down"; before: number; after: number }
	| { kind: "speed"; direction: "faster" | "slower"; beforeMs: number; afterMs: number }
	| { kind: "typingSpeed"; direction: "faster" | "slower"; before: number; after: number }
	| { kind: "typingAccuracy"; direction: "up" | "down"; before: number; after: number }
	| { kind: "typingMiss"; grapheme: string; runs: number; of: number }
	| { kind: "cardScore"; direction: "up" | "down"; before: number; after: number }
	| { kind: "cardImproved"; front: string; before: number; after: number }
	| { kind: "cardSlipping"; front: string; before: number; after: number };

/** Ascending string comparison (by UTF-16 code unit, not locale) for breaking ties when sorting. */
const bykey = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The wrong answer given at least `MIN_CONFUSION` times for the same prompt ("for め you answered nu"). */
export function confusions(
	mistakes: readonly Mistake[],
	characters: readonly CharacterTotals[],
): Insight[] {
	const answered = new Map(characters.map((c) => [c.promptKey, c.answered]));
	const counts = new Map<string, { promptKey: string; answer: string; count: number }>();
	for (const mistake of mistakes) {
		for (const raw of new Set(mistake.labels)) {
			const answer = raw.trim();
			if (!answer) continue;
			const id = `${mistake.promptKey}\u0000${answer.toLowerCase()}`;
			const entry = counts.get(id) ?? { promptKey: mistake.promptKey, answer, count: 0 };
			entry.count += 1;
			counts.set(id, entry);
		}
	}
	return [...counts.values()]
		.filter((e) => e.count >= MIN_CONFUSION && (answered.get(e.promptKey) ?? 0) >= MIN_SAMPLE)
		.sort((a, b) => b.count - a.count || bykey(a.promptKey, b.promptKey))
		.slice(0, MAX_PER_KIND)
		.map((e) => ({ kind: "confusion" as const, ...e }));
}

/** The kana rows, voiced and small kana folded into the row they belong to. */
export const KANA_ROWS = [
	"あいうえお",
	"かきくけこ",
	"さしすせそ",
	"たちつてと",
	"なにぬねの",
	"はひふへほ",
	"まみむめも",
	"やゆよ",
	"らりるれろ",
	"わをん",
] as const;
const SMALL: Record<string, string> = {
	ぁ: "あ",
	ぃ: "い",
	ぅ: "う",
	ぇ: "え",
	ぉ: "お",
	っ: "つ",
	ゃ: "や",
	ゅ: "ゆ",
	ょ: "よ",
	ゎ: "わ",
};

/** The row (its first kana) of a kana prompt key, or null for kanji and anything unknown. */
export function rowOf(promptKey: string): string | null {
	const at = promptKey.indexOf(":");
	const kind = promptKey.slice(0, at);
	if (kind !== "hiragana" && kind !== "katakana" && kind !== "pair") return null;
	const first = [...promptKey.slice(at + 1)][0] ?? "";
	const code = first.codePointAt(0) ?? 0;
	const hira = code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : first;
	const base = SMALL[hira] ?? hira.normalize("NFD").charAt(0);
	return KANA_ROWS.find((row) => row.includes(base))?.charAt(0) ?? null;
}

/** A row whose likely accuracy is clearly below the rest of the kana (the ranges do not overlap). */
export function rowPatterns(characters: readonly CharacterTotals[]): Insight[] {
	const rows = new Map<string, CharacterTotals[]>();
	for (const c of characters) {
		const row = rowOf(c.promptKey);
		if (row) rows.set(row, [...(rows.get(row) ?? []), c]);
	}
	const found: (Insight & { kind: "row"; gap: number })[] = [];
	for (const [row, list] of rows) {
		const mine = sumTotals(list);
		const rest = sumTotals([...rows].filter(([r]) => r !== row).flatMap(([, l]) => l));
		if (mine.answered < MIN_ROW || rest.answered < MIN_ROW) continue;
		const a = wilson(mine.firstTryCorrect, mine.answered);
		const b = wilson(rest.firstTryCorrect, rest.answered);
		if (!a || !b || a.high >= b.low) continue;
		found.push({
			kind: "row",
			row,
			rowAccuracy: mine.firstTryCorrect / mine.answered,
			restAccuracy: rest.firstTryCorrect / rest.answered,
			gap: b.low - a.high,
		});
	}
	return found
		.sort((x, y) => y.gap - x.gap || bykey(x.row, y.row))
		.slice(0, MAX_PER_KIND)
		.map(({ gap: _gap, ...insight }) => insight);
}

/** Characters whose range now sits entirely above where it was in the previous period. */
export function improvements(
	current: readonly CharacterTotals[],
	previous: readonly CharacterTotals[],
): Insight[] {
	const before = new Map(previous.map((c) => [c.promptKey, c]));
	const found: { promptKey: string; before: number; after: number; gap: number }[] = [];
	for (const now of current) {
		const was = before.get(now.promptKey);
		if (!was || now.answered < MIN_SAMPLE || was.answered < MIN_SAMPLE) continue;
		const a = wilson(was.firstTryCorrect, was.answered);
		const b = wilson(now.firstTryCorrect, now.answered);
		if (!a || !b || b.low <= a.high) continue;
		found.push({
			promptKey: now.promptKey,
			before: was.firstTryCorrect / was.answered,
			after: now.firstTryCorrect / now.answered,
			gap: b.low - a.high,
		});
	}
	return found
		.sort((x, y) => y.gap - x.gap || bykey(x.promptKey, y.promptKey))
		.slice(0, MAX_PER_KIND)
		.map(({ gap: _gap, ...rest }) => ({ kind: "improved" as const, ...rest }));
}

/** Overall accuracy and recognition time against the previous period of the same length. */
export function comparison(now: UsageTotals, before: UsageTotals): Insight[] {
	const out: Insight[] = [];
	if (now.answered >= MIN_COMPARE && before.answered >= MIN_COMPARE) {
		const a = accuracyOf(before);
		const b = accuracyOf(now);
		if (a.state === "ok" && b.state === "ok") {
			if (b.low > a.high)
				out.push({ kind: "accuracy", direction: "up", before: a.value, after: b.value });
			else if (b.high < a.low)
				out.push({ kind: "accuracy", direction: "down", before: a.value, after: b.value });
		}
	}
	if (now.responseCount >= MIN_COMPARE && before.responseCount >= MIN_COMPARE) {
		const beforeMs = before.responseMsSum / before.responseCount;
		const afterMs = now.responseMsSum / now.responseCount;
		if (beforeMs > 0 && Math.abs(afterMs / beforeMs - 1) >= SPEED_CHANGE)
			out.push({
				kind: "speed",
				direction: afterMs < beforeMs ? "faster" : "slower",
				beforeMs,
				afterMs,
			});
	}
	return out;
}

// --- Typing runs and cards ---------------------------------------------------------------------

/** Typing runs needed on each side of a comparison, and in a window before a missed character counts. */
export const MIN_RUNS_COMPARE = 5;
/** Typing runs needed in the period before a missed character is reported. */
export const MIN_RUNS_MISS = 4;
/** Card reviews needed on each side before the average score is compared. */
export const MIN_REVIEWS_COMPARE = 30;
/** Reviews of one card needed in a period before that card is compared with itself. */
export const MIN_CARD_REVIEWS = 3;
/** A card "was weak" below this score, and "is known" from the second one. */
export const CARD_WEAK = 0.5;
/**
 * The score from which a card counts as known, in the check for cards that went from weak to known
 * or back.
 */
export const CARD_STRONG = 0.8;

/** The arithmetic mean; NaN for an empty list. */
const mean = (values: readonly number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/**
 * The averages of two lists when they differ by clearly more than chance would: both have at
 * least `minN` values, and the gap is more than twice the standard error of the difference and at
 * least `minGap`. Otherwise null.
 */
export function clearShift(
	before: readonly number[],
	after: readonly number[],
	minN: number,
	minGap: (beforeMean: number) => number,
): { before: number; after: number } | null {
	if (before.length < minN || after.length < minN) return null;
	const spread = (values: readonly number[], m: number) =>
		values.reduce((sum, v) => sum + (v - m) ** 2, 0) / (values.length - 1) / values.length;
	const a = mean(before);
	const b = mean(after);
	const error = Math.sqrt(spread(before, a) + spread(after, b));
	const gap = Math.abs(b - a);
	return gap > 2 * error && gap >= minGap(a) ? { before: a, after: b } : null;
}

/** The speeds (characters per minute) of the runs that have one; runs without are left out. */
const cpmOf = (runs: readonly ChallengeResult[]) =>
	runs.flatMap((run) => (run.cpm === null ? [] : [run.cpm]));
/** The accuracies of the runs that have one; runs without are left out. */
const accuracyOfRuns = (runs: readonly ChallengeResult[]) =>
	runs.flatMap((run) => (run.accuracy === null ? [] : [run.accuracy]));

/** Typing speed and accuracy against the previous period of the same length. */
export function typingComparison(
	now: readonly ChallengeResult[],
	before: readonly ChallengeResult[],
): Insight[] {
	const out: Insight[] = [];
	const speed = clearShift(cpmOf(before), cpmOf(now), MIN_RUNS_COMPARE, (m) => m * SPEED_CHANGE);
	if (speed)
		out.push({
			kind: "typingSpeed",
			direction: speed.after > speed.before ? "faster" : "slower",
			...speed,
		});
	const accuracy = clearShift(
		accuracyOfRuns(before),
		accuracyOfRuns(now),
		MIN_RUNS_COMPARE,
		() => 0.03,
	);
	if (accuracy)
		out.push({
			kind: "typingAccuracy",
			direction: accuracy.after > accuracy.before ? "up" : "down",
			...accuracy,
		});
	return out;
}

/** Characters missed on the first try in at least three runs and in half of the runs. */
export function typingMisses(runs: readonly ChallengeResult[]): Insight[] {
	if (runs.length < MIN_RUNS_MISS) return [];
	const seen = new Map<string, number>();
	for (const run of runs) {
		for (const grapheme of new Set(run.errorGraphemes.map((e) => e.grapheme))) {
			seen.set(grapheme, (seen.get(grapheme) ?? 0) + 1);
		}
	}
	return [...seen.entries()]
		.filter(([, count]) => count >= 3 && count * 2 >= runs.length)
		.sort((a, b) => b[1] - a[1] || bykey(a[0], b[0]))
		.slice(0, MAX_PER_KIND)
		.map(([grapheme, count]) => ({
			kind: "typingMiss" as const,
			grapheme,
			runs: count,
			of: runs.length,
		}));
}

/** The average card score against the previous period of the same length. */
export function cardComparison(
	now: readonly CardReviewResult[],
	before: readonly CardReviewResult[],
): Insight[] {
	const shift = clearShift(
		before.map((r) => r.result),
		now.map((r) => r.result),
		MIN_REVIEWS_COMPARE,
		() => 0.05,
	);
	return shift
		? [{ kind: "cardScore", direction: shift.after > shift.before ? "up" : "down", ...shift }]
		: [];
}

/**
 * Cards reviewed at least three times in both periods that went from weak (below 50%) to known
 * (80% or more), or the other way round. Cards that no longer exist are not named.
 */
export function cardChanges(
	now: readonly CardReviewResult[],
	before: readonly CardReviewResult[],
	fronts: Readonly<Record<string, string>>,
): Insight[] {
	const scores = (reviews: readonly CardReviewResult[]) => {
		const byCard = new Map<string, number[]>();
		for (const review of reviews) {
			if (review.cardId === null || fronts[review.cardId] === undefined) continue;
			byCard.set(review.cardId, [...(byCard.get(review.cardId) ?? []), review.result]);
		}
		return byCard;
	};
	const was = scores(before);
	const is = scores(now);
	const better: { front: string; before: number; after: number }[] = [];
	const worse: { front: string; before: number; after: number }[] = [];
	for (const [id, list] of is) {
		const old = was.get(id);
		if (!old || list.length < MIN_CARD_REVIEWS || old.length < MIN_CARD_REVIEWS) continue;
		const row = { front: fronts[id], before: mean(old), after: mean(list) };
		if (row.before < CARD_WEAK && row.after >= CARD_STRONG) better.push(row);
		else if (row.before >= CARD_STRONG && row.after < CARD_WEAK) worse.push(row);
	}
	const rank = (a: { front: string; before: number; after: number }, b: typeof a) =>
		Math.abs(b.after - b.before) - Math.abs(a.after - a.before) || bykey(a.front, b.front);
	return [
		...better
			.sort(rank)
			.slice(0, MAX_PER_KIND)
			.map((row) => ({ kind: "cardImproved" as const, ...row })),
		...worse
			.sort(rank)
			.slice(0, MAX_PER_KIND)
			.map((row) => ({ kind: "cardSlipping" as const, ...row })),
	];
}
