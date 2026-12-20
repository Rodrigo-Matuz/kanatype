import type { CardRecord } from "./library";
import { type CardMemory, RETURN_BELOW } from "./memory";
import { afterAnswer, type CardSession, EMPTY_SESSION, pickNext, SESSION_SIZE } from "./picker";

/**
 * One review session: a run of answers over the cards of a deck. Pure state, so the screen only
 * draws it. The session is `SESSION_SIZE` answers, or two per card in a small deck.
 */
export type ReviewState = {
	session: CardSession;
	/** What each card's memory is now, including answers given in this session. */
	memories: Record<string, CardMemory>;
	/** The card being asked; null when the session is over. */
	currentId: string | null;
	/** Every answer so far, in order. */
	answers: { id: string; result: number }[];
	/** How many answers the session lasts. */
	length: number;
};

/**
 * How many answers a session lasts: `SESSION_SIZE`, or two per card when that is fewer (so 0 for
 * no cards).
 */
export function sessionLength(cardCount: number): number {
	return Math.min(SESSION_SIZE, cardCount * 2);
}

/**
 * Starts a session over `cards`, using each card's stored memory. `random` picks the first card;
 * `currentId` is null when there are no cards.
 */
export function startReview(cards: readonly CardRecord[], random: () => number): ReviewState {
	const memories: Record<string, CardMemory> = {};
	for (const card of cards) memories[card.id] = card.memory;
	const length = sessionLength(cards.length);
	return {
		session: EMPTY_SESSION,
		memories,
		currentId: length === 0 ? null : pickNext(cards, EMPTY_SESSION, random),
		answers: [],
		length,
	};
}

/** The state after the current card was answered with `result`, which left it with `memory`. */
export function answerCurrent(
	state: ReviewState,
	cards: readonly CardRecord[],
	result: number,
	memory: CardMemory,
	random: () => number,
): ReviewState {
	if (state.currentId === null) return state;
	const id = state.currentId;
	const memories = { ...state.memories, [id]: memory };
	const session = afterAnswer(state.session, id, result);
	const answers = [...state.answers, { id, result }];
	const done = answers.length >= state.length;
	const pool = cards.map((card) => ({ id: card.id, memory: memories[card.id] ?? card.memory }));
	return {
		session,
		memories,
		answers,
		length: state.length,
		currentId: done ? null : pickNext(pool, session, random),
	};
}

/**
 * The totals shown at the end of a review session, from `summarize`; computed from the answers and
 * not stored.
 */
export type ReviewSummary = {
	answered: number;
	/** Mean result, 0 to 1. */
	average: number;
	/** Cards whose last answer was weak, weakest first, each once. */
	toPractise: string[];
};

/**
 * The number of answers, their mean result (0 when there are none) and the cards to practise:
 * those whose latest result in this session is below `RETURN_BELOW`, weakest first.
 */
export function summarize(state: ReviewState): ReviewSummary {
	const answered = state.answers.length;
	const average =
		answered === 0 ? 0 : state.answers.reduce((sum, a) => sum + a.result, 0) / answered;
	const last = new Map<string, number>();
	for (const answer of state.answers) last.set(answer.id, answer.result);
	const toPractise = [...last.entries()]
		.filter(([, result]) => result < RETURN_BELOW)
		.sort((a, b) => a[1] - b[1])
		.map(([id]) => id);
	return { answered, average, toPractise };
}
