import type { CardRecord } from "./library";
import { type Match, matchAnswer } from "./match";
import { type CardMemory, simpleResult, updateMemory } from "./memory";

/** A card with no answers has only a front: the learner says whether they remember it. */
export function isSimple(card: Pick<CardRecord, "answers">): boolean {
	return card.answers.length === 0;
}

/**
 * What the learner did with a card: typed an answer (`hinted` when a hint or a peek was used),
 * said whether they remembered a simple card (`timeMs` is how long that took, in milliseconds), or
 * skipped it.
 */
export type AnswerInput =
	| { kind: "typed"; typed: string; hinted: boolean }
	| { kind: "remembered"; remembered: boolean; timeMs: number }
	| { kind: "skipped" };

/**
 * The outcome of one answer, as returned by `gradeCard`: not stored as such, but its `memory` is
 * what gets saved for the card.
 */
export type Graded = {
	/** 0 to 1: how well the card was known this time. */
	result: number;
	memory: CardMemory;
	/** The comparison, for a typed answer. */
	match: Match | null;
	/** What the same typing would have scored without the hint's cap (typed answers only). */
	uncapped: Match | null;
};

/**
 * What one answer means for a card: its result and the card's new memory. Normal cards are
 * scored from what was typed; simple cards from yes/no and how long it took (a miss, a skip or a
 * peek is never timed). A skipped card counts as not known.
 */
export function gradeCard(card: CardRecord, input: AnswerInput): Graded {
	if (input.kind === "typed") {
		const match = matchAnswer(input.typed, card.answers, input.hinted);
		const uncapped = input.hinted ? matchAnswer(input.typed, card.answers, false) : match;
		return {
			result: match.score,
			memory: updateMemory(card.memory, match.score),
			match,
			uncapped,
		};
	}
	if (input.kind === "remembered") {
		// Whole milliseconds: the time is stored and shown to the learner as such.
		const timeMs = Math.round(input.timeMs);
		const result = simpleResult(input.remembered, timeMs, card.memory);
		return {
			result,
			memory: updateMemory(card.memory, result, input.remembered ? timeMs : undefined),
			match: null,
			uncapped: null,
		};
	}
	return { result: 0, memory: updateMemory(card.memory, 0), match: null, uncapped: null };
}

/** How much of an answer a hint shows. */
export const HINT_SHARE = 0.3;

/**
 * A hint: about 30% of the answer's letters, spread evenly through it and not just at the start,
 * with the rest hidden as dots. A one-letter answer shows nothing; no answer is ever shown whole.
 */
export function hintFor(answer: string): string {
	const text = answer.trim().replace(/\s+/g, " ");
	const letters = [...text].filter((char) => char !== " ").length;
	if (letters === 0) return "";
	const shown =
		letters === 1 ? 0 : Math.min(letters - 1, Math.max(1, Math.floor(letters * HINT_SHARE)));
	const reveal = new Set<number>();
	for (let i = 0; i < shown; i++) reveal.add(Math.floor(((i + 0.5) * letters) / shown));
	let index = 0;
	return [...text]
		.map((char) => {
			if (char === " ") return char;
			return reveal.has(index++) ? char : "·";
		})
		.join("");
}
