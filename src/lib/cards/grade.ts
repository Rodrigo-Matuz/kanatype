import type { CardRecord } from "./library";
import { type Match, matchAnswer } from "./match";
import { type CardMemory, simpleResult, updateMemory } from "./memory";

/** A card with no answers has only a front: the learner says whether they remember it. */
export function isSimple(card: Pick<CardRecord, "answers">): boolean {
	return card.answers.length === 0;
}

export type AnswerInput =
	| { kind: "typed"; typed: string; hinted: boolean }
	| { kind: "remembered"; remembered: boolean; timeMs: number }
	| { kind: "skipped" };

export type Graded = {
	/** 0 to 1: how well the card was known this time. */
	result: number;
	memory: CardMemory;
	/** The comparison, for a typed answer. */
	match: Match | null;
};

/**
 * What one answer means for a card: its result and the card's new memory. Normal cards are
 * scored from what was typed; simple cards from yes/no and how long it took (a miss, a skip or a
 * peek is never timed). A skipped card counts as not known.
 */
export function gradeCard(card: CardRecord, input: AnswerInput): Graded {
	if (input.kind === "typed") {
		const match = matchAnswer(input.typed, card.answers, input.hinted);
		return { result: match.score, memory: updateMemory(card.memory, match.score), match };
	}
	if (input.kind === "remembered") {
		const result = simpleResult(input.remembered, input.timeMs, card.memory);
		return {
			result,
			memory: updateMemory(card.memory, result, input.remembered ? input.timeMs : undefined),
			match: null,
		};
	}
	return { result: 0, memory: updateMemory(card.memory, 0), match: null };
}

/** The first letter of every word, the rest hidden: enough to jog memory, not to answer. */
export function hintFor(answer: string): string {
	return answer
		.trim()
		.split(/\s+/)
		.map((word) => {
			const [first = "", ...rest] = [...word];
			return rest.length === 0 ? first : `${first}${"·".repeat(rest.length)}`;
		})
		.join(" ");
}
