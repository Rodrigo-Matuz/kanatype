/**
 * Scores what the learner typed against what a card's back says, from 0 to 1.
 *
 * Pure and deterministic. The rules, in the order they apply:
 * - Case, spacing, accents' presence and punctuation are ignored; the text is compared as
 *   words (or as single characters when it has no spaces, as Japanese does).
 * - A word in the right place counts in full, a right word in the wrong place counts half.
 * - Missing or extra words lower the score (a harmonic mean of "how much of the answer was
 *   given" and "how much of what was typed was right").
 * - One slip in a long word (five or more letters: a wrong, missing or extra letter, or two swapped
 *   neighbours) still counts as that word, with a small cost.
 * - A card may list several accepted answers; the best one counts.
 */

export type Verdict = "exact" | "close" | "partial" | "wrong";

/**
 * The result of comparing a typed answer with a card's accepted answers; computed on the fly and
 * not stored.
 */
export type Match = {
	/** 0 to 1. */
	score: number;
	verdict: Verdict;
	/** Which accepted answer matched best (an index into the list passed in). */
	answerIndex: number;
};

/** A right word in the wrong place counts this much of a right word in the right place. */
export const MISPLACED_CREDIT = 0.5;
/** Each corrected slip multiplies the score by this. */
export const TYPO_FACTOR = 0.95;
/** Words shorter than this must be typed exactly. */
export const TYPO_MIN_LENGTH = 5;
/** An answer from this score up is "close", from `CLOSE` on up to `EXACT` below it. */
export const EXACT = 0.995;
/** The lowest score that is still a "close" verdict. */
export const CLOSE = 0.85;
/** The lowest score that is still a "partial" verdict; anything below counts as wrong. */
export const PARTIAL = 0.4;
/** A hint or a peek at the answer caps the score here, so it never counts as knowing the card. */
export const HINT_CAP = 0.5;

const COMBINING_MARKS = /\p{M}/gu;
const PUNCTUATION = /[\p{P}\p{S}]/gu;
const THOUSANDS_COMMA = /(?<=\d),(?=\d{3}(?!\d))/g;
const CJK = /[\u3040-\u30ff\u3400-\u9fff]/u; // kana and kanji

/** Case, width, spacing and punctuation folded away; accents are kept. */
export function normalize(text: string): string {
	return text
		.normalize("NFKC")
		.toLowerCase()
		.replace(THOUSANDS_COMMA, "")
		.replace(PUNCTUATION, " ")
		.replace(/\s+/g, " ")
		.trim();
}

/** The same without accents, so "voce" and "você" can be told apart from a real mistake. */
function foldAccents(text: string): string {
	return text.normalize("NFD").replace(COMBINING_MARKS, "").normalize("NFC");
}

/** Words, or single characters for Japanese written without spaces. */
export function tokenize(normalized: string): string[] {
	if (!normalized) return [];
	return !normalized.includes(" ") && CJK.test(normalized)
		? [...normalized]
		: normalized.split(" ");
}

/** One letter wrong, missing or extra, or two neighbouring letters swapped. */
function editDistanceAtMostOne(a: string, b: string): boolean {
	if (a === b) return true;
	if (Math.abs(a.length - b.length) > 1) return false;
	let i = 0;
	while (i < a.length && i < b.length && a[i] === b[i]) i++;
	if (a.length === b.length) {
		return (
			a.slice(i + 1) === b.slice(i + 1) ||
			(a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2))
		);
	}
	return a.length > b.length ? a.slice(i + 1) === b.slice(i) : b.slice(i + 1) === a.slice(i);
}

/** Longest run of tokens that appear in both lists in the same order. */
function longestCommonSubsequence(a: readonly string[], b: readonly string[]): number {
	let previous = new Array<number>(b.length + 1).fill(0);
	for (const x of a) {
		const row = new Array<number>(b.length + 1).fill(0);
		for (let j = 1; j <= b.length; j++) {
			row[j] = x === b[j - 1] ? previous[j - 1] + 1 : Math.max(previous[j], row[j - 1]);
		}
		previous = row;
	}
	return previous[b.length];
}

/** How many typed tokens exist in the answer, counting each answer token once. */
function overlap(typed: readonly string[], expected: readonly string[]): number {
	const left = new Map<string, number>();
	for (const token of expected) left.set(token, (left.get(token) ?? 0) + 1);
	let count = 0;
	for (const token of typed) {
		const remaining = left.get(token) ?? 0;
		if (remaining > 0) {
			left.set(token, remaining - 1);
			count++;
		}
	}
	return count;
}

/** Replaces typed words that are one slip away from an unmatched answer word, and counts them. */
function correctSlips(
	typed: readonly string[],
	expected: readonly string[],
): { tokens: string[]; slips: number } {
	const unmatched = new Map<string, number>();
	for (const token of expected) unmatched.set(token, (unmatched.get(token) ?? 0) + 1);
	for (const token of typed) {
		const remaining = unmatched.get(token) ?? 0;
		if (remaining > 0) unmatched.set(token, remaining - 1);
	}
	let slips = 0;
	const tokens = typed.map((token) => {
		if (token.length < TYPO_MIN_LENGTH || (unmatched.get(token) ?? 0) > 0) return token;
		// `token` is not an answer word still waiting to be matched: is it a slip of one?
		for (const [candidate, remaining] of unmatched) {
			if (remaining > 0 && candidate.length >= TYPO_MIN_LENGTH && candidate !== token) {
				if (editDistanceAtMostOne(token, candidate)) {
					unmatched.set(candidate, remaining - 1);
					slips++;
					return candidate;
				}
			}
		}
		return token;
	});
	return { tokens, slips };
}

/**
 * How well one typed text matches one accepted answer, from 0 to 1. 0 when either is empty after
 * normalizing, 1 for the same text, 0.95 when only accents differ; otherwise a word-overlap score
 * (F1) that gives less credit to misplaced words and is lowered for each word fixed as a slip.
 */
function scoreOne(typedText: string, expectedText: string): number {
	const typed = normalize(typedText);
	const expected = normalize(expectedText);
	if (!typed || !expected) return 0;
	if (typed === expected) return 1;
	if (foldAccents(typed) === foldAccents(expected)) return 0.95;

	const expectedTokens = tokenize(expected);
	const { tokens, slips } = correctSlips(tokenize(typed), expectedTokens);
	const matched = overlap(tokens, expectedTokens);
	if (matched === 0) return 0;
	const inPlace = longestCommonSubsequence(tokens, expectedTokens);
	const credit = inPlace + MISPLACED_CREDIT * (matched - inPlace);
	const recall = credit / expectedTokens.length;
	const precision = credit / tokens.length;
	const f1 = (2 * recall * precision) / (recall + precision);
	return f1 * TYPO_FACTOR ** slips;
}

/**
 * The verdict for a score: "exact" from `EXACT`, "close" from `CLOSE`, "partial" from `PARTIAL`,
 * otherwise "wrong".
 */
export function verdictFor(score: number): Verdict {
	if (score >= EXACT) return "exact";
	if (score >= CLOSE) return "close";
	if (score >= PARTIAL) return "partial";
	return "wrong";
}

/**
 * The learner's typed answer against every accepted answer; the best one counts. `hinted` (a
 * hint or a peek) caps the score so it cannot read as knowing the card.
 */
export function matchAnswer(typed: string, accepted: readonly string[], hinted = false): Match {
	let best = { score: 0, answerIndex: 0 };
	accepted.forEach((answer, answerIndex) => {
		const score = scoreOne(typed, answer);
		if (score > best.score) best = { score, answerIndex };
	});
	const score = hinted ? Math.min(best.score, HINT_CAP) : best.score;
	return { score, verdict: verdictFor(score), answerIndex: best.answerIndex };
}
