import { normalizeTyped } from "./normalize";
import { graphemes, type Segment } from "./segment";

/** A pause longer than this is not typing time: it is left out and counted separately. */
export const IDLE_GAP_MS = 30_000;
/** Speeds are not reported for a run shorter than this. */
export const MIN_RATE_MS = 1_000;
/** How many wrongly typed characters a result remembers. */
export const TOP_ERRORS = 20;

/**
 * How one character of the passage is shown: `pending` (not typed yet), `correct`, `incorrect`
 * (typed and wrong now) or `corrected` (wrong when first typed, right now).
 */
export type CellStatus = "pending" | "correct" | "incorrect" | "corrected";

/**
 * Everything about one run through one passage. Plain data, replaced (never mutated) by each
 * step, so it can be tested without a screen and kept in React state.
 *
 * The answer is judged as text that has been committed (typed, or confirmed from an IME), one
 * user-perceived character at a time. Backspace is allowed and counted.
 */
export type TypingState = {
	target: readonly string[];
	/** What is typed now, truncated to the length of the target. */
	typed: readonly string[];
	/** Whether the character at each position was right when it was first typed ("o" or "x"). */
	first: readonly ("o" | "x")[];
	/** Characters removed from the end (Backspace), counted across the run. */
	deleted: number;
	/** First-try mistakes by the character that was expected. */
	wrong: Readonly<Record<string, number>>;
	startedAt: number | null;
	lastAt: number | null;
	activeMs: number;
	idleMs: number;
	idleGaps: number;
	finishedAt: number | null;
};

/**
 * A new run for `passage`, split into characters by `segment` (graphemes by default): nothing
 * typed and the clock not started.
 */
export function createTyping(passage: string, segment: Segment = graphemes): TypingState {
	return {
		target: segment(passage),
		typed: [],
		first: [],
		deleted: 0,
		wrong: {},
		startedAt: null,
		lastAt: null,
		activeMs: 0,
		idleMs: 0,
		idleGaps: 0,
		finishedAt: null,
	};
}

/** Advances the clock to `at`, counting the gap since the last event as typing or idle time. */
function tick(state: TypingState, at: number): TypingState {
	if (state.startedAt === null || state.lastAt === null) {
		return { ...state, startedAt: at, lastAt: at };
	}
	const gap = Math.max(0, at - state.lastAt);
	return gap > IDLE_GAP_MS
		? { ...state, lastAt: at, idleMs: state.idleMs + gap, idleGaps: state.idleGaps + 1 }
		: { ...state, lastAt: at, activeMs: state.activeMs + gap };
}

/**
 * Starts the clock without any text, for the first key press or the start of an IME
 * composition, so the time to produce the first character is counted.
 */
export function beginTyping(state: TypingState, at: number): TypingState {
	return state.finishedAt !== null || state.startedAt !== null ? state : tick(state, at);
}

/** Whether the whole passage is typed with no mistake left. An empty passage is never exact. */
export const isExact = (state: TypingState) =>
	state.target.length > 0 &&
	state.typed.length === state.target.length &&
	state.typed.every((char, i) => char === state.target[i]);

/**
 * Takes the whole committed answer (the value of the field) at time `at`. Only characters beyond
 * the furthest point reached before are judged as first tries; editing earlier characters
 * changes whether they count as right now, never how the first try went. Typing the whole
 * passage correctly finishes the run.
 */
export function applyInput(
	state: TypingState,
	value: string,
	at: number,
	segment: Segment = graphemes,
): TypingState {
	if (state.finishedAt !== null) return state;
	const typed = segment(normalizeTyped(value)).slice(0, state.target.length);
	const unchanged =
		typed.length === state.typed.length && typed.every((char, i) => char === state.typed[i]);
	if (unchanged) return state;
	let next = tick(state, at);
	const first = [...next.first];
	const wrong = { ...next.wrong };
	for (let i = first.length; i < typed.length; i++) {
		if (typed[i] === next.target[i]) {
			first.push("o");
		} else {
			first.push("x");
			wrong[next.target[i]] = (wrong[next.target[i]] ?? 0) + 1;
		}
	}
	next = {
		...next,
		typed,
		first,
		wrong,
		deleted: next.deleted + Math.max(0, state.typed.length - typed.length),
	};
	return isExact(next) ? { ...next, finishedAt: at } : next;
}

/** Ends the run now, for a learner who stops before the end (or who finishes with mistakes). */
export function finishTyping(state: TypingState, at: number): TypingState {
	if (state.finishedAt !== null || state.startedAt === null) return state;
	const ticked = tick(state, at);
	return { ...ticked, finishedAt: at };
}

/**
 * How the character at `index` is shown: `pending` if not typed yet, `incorrect` if it differs
 * from the target, `corrected` if right now but wrong the first time, else `correct`.
 */
export function cellStatus(state: TypingState, index: number): CellStatus {
	if (index >= state.typed.length) return "pending";
	if (state.typed[index] !== state.target[index]) return "incorrect";
	return state.first[index] === "x" ? "corrected" : "correct";
}

const NO_SPACES =
	/[\p{scx=Han}\p{scx=Hiragana}\p{scx=Katakana}\p{scx=Thai}\p{scx=Lao}\p{scx=Khmer}\p{scx=Myanmar}]/u;
const LETTER = /\p{L}/u;

/** True when most of the letters belong to scripts written with spaces between words. */
export function usesWordSpaces(target: readonly string[]): boolean {
	let letters = 0;
	let unspaced = 0;
	for (const char of target) {
		if (!LETTER.test(char)) continue;
		letters += 1;
		if (NO_SPACES.test(char)) unspaced += 1;
	}
	return letters > 0 && unspaced / letters < 0.5;
}

/**
 * The results of a typing run, from `metrics`; computed from the `TypingState` and not stored by
 * itself. Times are in milliseconds, counts in characters (graphemes).
 */
export type TypingMetrics = {
	/** Length of the passage, in characters (graphemes). */
	characters: number;
	typed: number;
	/** Right now, at the end of the run. */
	correct: number;
	/** Wrong now, among what was typed. */
	incorrect: number;
	/** Wrong the first time but right now. */
	corrected: number;
	firstTryCorrect: number;
	firstTryWrong: number;
	deleted: number;
	activeMs: number;
	idleMs: number;
	idleGaps: number;
	/** Correct characters per minute of typing time; null for a run that is too short. */
	cpm: number | null;
	/** Typed characters / 5 per minute, only for texts written with spaces between words. */
	wpm5: number | null;
	/** Share of characters that were right the first time they were typed (0 to 1). */
	accuracy: number | null;
	/** Typed the whole passage with no mistakes left. */
	completed: boolean;
	errorGraphemes: { grapheme: string; count: number }[];
};

/** Rounds to one decimal place. */
const round1 = (value: number) => Math.round(value * 10) / 10;

/**
 * The results of a run, which can be asked for mid-run. `cpm` and `wpm5` are null until
 * MIN_RATE_MS of typing time has passed (`wpm5` also for texts without word spaces), and
 * `accuracy` is null before anything is typed. `errorGraphemes` has at most TOP_ERRORS entries,
 * most missed first.
 */
export function metrics(state: TypingState): TypingMetrics {
	let correct = 0;
	let corrected = 0;
	for (let i = 0; i < state.typed.length; i++) {
		if (state.typed[i] === state.target[i]) {
			correct += 1;
			if (state.first[i] === "x") corrected += 1;
		}
	}
	const firstTryCorrect = state.first.filter((flag) => flag === "o").length;
	const firstTryWrong = state.first.length - firstTryCorrect;
	const minutes = state.activeMs / 60_000;
	const rated = state.activeMs >= MIN_RATE_MS;
	return {
		characters: state.target.length,
		typed: state.typed.length,
		correct,
		incorrect: state.typed.length - correct,
		corrected,
		firstTryCorrect,
		firstTryWrong,
		deleted: state.deleted,
		activeMs: state.activeMs,
		idleMs: state.idleMs,
		idleGaps: state.idleGaps,
		cpm: rated ? round1(correct / minutes) : null,
		wpm5:
			rated && usesWordSpaces(state.target) ? round1(state.typed.length / 5 / minutes) : null,
		accuracy: state.first.length > 0 ? firstTryCorrect / state.first.length : null,
		completed: isExact(state),
		errorGraphemes: Object.entries(state.wrong)
			.map(([grapheme, count]) => ({ grapheme, count }))
			.sort((a, b) => b.count - a.count || a.grapheme.localeCompare(b.grapheme))
			.slice(0, TOP_ERRORS),
	};
}
