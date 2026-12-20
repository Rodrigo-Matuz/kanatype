import type { PracticeSelection } from "@/data/practice-pool";
import type { Language } from "@/i18n/translation";
import type { AnswerFormat, ShownAs } from "@/lib/adaptive/model";
import type { KanaMode } from "@/lib/practice/modes";
import { promptText } from "@/lib/practice/prompt";
import type { JapaneseItem, ScriptType } from "@/types";

/** How long a correct answer stays on screen before the next prompt. */
export const ADVANCE_DELAY_MS = 550;

/**
 * The practice session as a pure state machine. Everything that depends on the outside world
 * (the pool of prompts and the adaptive draw) is passed in as `SessionDeps`, so the same events
 * always lead to the same state, and a seeded draw makes a whole session reproducible.
 * Timers, progress tracking and storage are the hook's job (`usePracticeSession`).
 */
export type SessionDeps = {
	pool(
		scripts: readonly ScriptType[],
		selection: PracticeSelection,
		language: Language,
		kanaMode: KanaMode,
	): JapaneseItem[];
	pick(
		pool: readonly JapaneseItem[],
		previous: JapaneseItem | null,
	): { item: JapaneseItem; review: boolean };
};

/**
 * The practice session's state, changed only through `reduceSession`: the settings in force, the
 * prompt on screen and the counters. Times are epoch ms.
 */
export type SessionState = {
	scripts: ScriptType[];
	selection: PracticeSelection;
	language: Language;
	/** Mixed or paired kana; only matters while both kana scripts are on. */
	kanaMode: KanaMode;
	format: AnswerFormat;
	current: JapaneseItem;
	/** The current prompt came from the review/contrast path. */
	review: boolean;
	/** A hint was used on the current prompt. */
	hinted: boolean;
	/** Active time from showing the prompt to the first answer or skip; null until then. */
	responseMs: number | null;
	/** Correct answers this session. */
	completed: number;
	/**
	 * How many prompts have been drawn this session. It tells two questions apart when the same
	 * prompt is drawn twice in a row, which aggressive practice does on purpose.
	 */
	serial: number;
	streak: number;
	/** A correct answer was credited and the next prompt is waiting for the delay to pass. */
	pendingAdvance: boolean;
	/** Session start, and when the current prompt was first shown (epoch ms). */
	startedAt: number;
	shownAt: number;
	/** Time the page spent hidden since `shownAt`; `hiddenSince` is set while it is hidden. */
	hiddenMs: number;
	hiddenSince: number | null;
};

/**
 * Something that happens in a practice session, applied by `reduceSession`. `at` is epoch ms; a
 * `correct` or `wrong` event without it leaves the response time unrecorded.
 */
export type SessionEvent =
	| { type: "correct"; at?: number }
	| { type: "wrong"; at?: number }
	| { type: "hint" }
	| { type: "skip"; at: number }
	| { type: "advance"; at: number }
	| { type: "scripts"; scripts: ScriptType[]; at: number }
	| { type: "selection"; selection: PracticeSelection; at: number }
	| { type: "language"; language: Language; at: number }
	| { type: "format"; format: AnswerFormat; at: number }
	| { type: "kanaMode"; kanaMode: KanaMode; at: number }
	/** The practice page was left: a credited answer must not be offered again on return. */
	| { type: "leave"; at: number }
	| { type: "hidden"; at: number }
	| { type: "visible"; at: number };

/**
 * What `startSession` needs: the settings to begin with and `at`, the start time in epoch ms.
 * `kanaMode` defaults to mixed.
 */
export type SessionStart = {
	scripts: ScriptType[];
	selection: PracticeSelection;
	language: Language;
	kanaMode?: KanaMode;
	format: AnswerFormat;
	at: number;
};

/**
 * The first state of a session: draws the first prompt for `start` with no previous item.
 * `kanaMode` defaults to mixed, the counters start at 0, and `start.at` (epoch ms) is both the
 * session start and when the first prompt was shown.
 */
export function startSession(start: SessionStart, deps: SessionDeps): SessionState {
	const { item, review } = deps.pick(
		deps.pool(start.scripts, start.selection, start.language, start.kanaMode ?? "mixed"),
		null,
	);
	return {
		scripts: start.scripts,
		selection: start.selection,
		language: start.language,
		kanaMode: start.kanaMode ?? "mixed",
		format: start.format,
		current: item,
		review,
		hinted: false,
		responseMs: null,
		completed: 0,
		serial: 0,
		streak: 0,
		pendingAdvance: false,
		startedAt: start.at,
		shownAt: start.at,
		hiddenMs: 0,
		hiddenSince: null,
	};
}

/** Shows a new prompt, drawn from the pool of the given scripts, selection and language. */
function showNext(
	state: SessionState,
	change: Partial<Pick<SessionState, "scripts" | "selection" | "language" | "kanaMode">>,
	at: number,
	deps: SessionDeps,
): SessionState {
	const next = { ...state, ...change };
	const { item, review } = deps.pick(
		deps.pool(next.scripts, next.selection, next.language, next.kanaMode),
		state.current,
	);
	return {
		...next,
		current: item,
		review,
		serial: state.serial + 1,
		hinted: false,
		responseMs: null,
		pendingAdvance: false,
		shownAt: at,
		hiddenMs: 0,
		hiddenSince: state.hiddenSince === null ? null : at,
	};
}

/**
 * Whether two items are the same question: same type and prompt text and, for kanji, the same kind
 * of question.
 */
const sameItem = (a: JapaneseItem, b: JapaneseItem): boolean =>
	a.type === b.type &&
	promptText(a) === promptText(b) &&
	(a.type !== "kanji" || a.question === (b as typeof a).question);

/** The time to the first answer: kept once set, taken from `at` when this is the first. */
function firstAnswer(state: SessionState, at: number | undefined): number | null {
	if (state.responseMs !== null || at === undefined) return state.responseMs;
	return activeMs(state, at);
}

/**
 * The state after an event, without changing `state`. Events that change nothing return the same
 * object, and anything that draws a new prompt goes through `deps`. `at` on events is epoch ms.
 */
export function reduceSession(
	state: SessionState,
	event: SessionEvent,
	deps: SessionDeps,
): SessionState {
	switch (event.type) {
		case "correct":
			// A second answer while the first one waits to advance must not be credited twice.
			if (state.pendingAdvance) return state;
			return {
				...state,
				completed: state.completed + 1,
				streak: state.streak + 1,
				pendingAdvance: true,
				responseMs: firstAnswer(state, event.at),
			};
		case "wrong":
			return { ...state, streak: 0, responseMs: firstAnswer(state, event.at) };
		case "hint":
			return state.hinted ? state : { ...state, hinted: true };
		case "skip":
			// A credited answer keeps its streak; skipping then only moves on sooner.
			return showNext(
				state.pendingAdvance ? state : { ...state, streak: 0 },
				{},
				event.at,
				deps,
			);
		case "advance":
			return showNext(state, {}, event.at, deps);
		case "leave":
			return state.pendingAdvance ? showNext(state, {}, event.at, deps) : state;
		case "scripts":
			return showNext(state, { scripts: event.scripts }, event.at, deps);
		case "selection":
			return showNext(state, { selection: event.selection }, event.at, deps);
		case "kanaMode":
			return event.kanaMode === state.kanaMode
				? state
				: showNext(state, { kanaMode: event.kanaMode }, event.at, deps);
		case "format": {
			if (event.format === state.format) return state;
			// A credited answer is waiting to advance: move on now rather than re-ask it.
			const moved = state.pendingAdvance ? showNext(state, {}, event.at, deps) : state;
			return { ...moved, format: event.format };
		}
		case "language": {
			if (event.language === state.language) return state;
			// A credited answer must not be asked again in the new language: draw a fresh one.
			if (state.pendingAdvance) {
				return showNext(state, { language: event.language }, event.at, deps);
			}
			const pool = deps.pool(state.scripts, state.selection, event.language, state.kanaMode);
			// Keep the same question in the new language when it exists there.
			const same = pool.find((item) => sameItem(item, state.current));
			if (same) return { ...state, language: event.language, current: same };
			return showNext(state, { language: event.language }, event.at, deps);
		}
		case "hidden":
			return state.hiddenSince === null ? { ...state, hiddenSince: event.at } : state;
		case "visible":
			if (state.hiddenSince === null) return state;
			return {
				...state,
				hiddenMs: state.hiddenMs + Math.max(0, event.at - state.hiddenSince),
				hiddenSince: null,
			};
	}
}

/** How long the current prompt has been in front of the learner, not counting hidden time. */
export function activeMs(state: SessionState, now: number): number {
	const paused =
		state.hiddenMs + (state.hiddenSince === null ? 0 : Math.max(0, now - state.hiddenSince));
	return Math.max(0, now - state.shownAt - paused);
}

/** What the learner is doing right now, for the footer tips, Discord and similar. */
export type PracticeActivity = {
	scripts: readonly ScriptType[];
	/** The script of the prompt on screen. */
	itemType: JapaneseItem["type"];
	format: AnswerFormat;
	answered: number;
	streak: number;
	startedAt: number;
};

/**
 * A snapshot of the session for display: scripts, the script of the current prompt, format,
 * correct answers so far, streak and start time.
 */
export function activityOf(state: SessionState): PracticeActivity {
	return {
		scripts: state.scripts,
		itemType: state.current.type,
		format: state.format,
		answered: state.completed,
		streak: state.streak,
		startedAt: state.startedAt,
	};
}

/**
 * Identifies the question on screen. It stays the same while the same prompt is shown, so the
 * answer field keeps its focus (and the phone keyboard stays up) between re-renders, and changes
 * for every new prompt, language or JLPT selection. (The session adds its `serial`, for the same
 * prompt drawn twice in a row.)
 */
export function questionKeyOf(
	language: Language,
	item: JapaneseItem,
	selection: PracticeSelection,
): string {
	return `${language}-${item.type}-${promptText(item)}-${selection.level}-${selection.scope}`;
}

/** How the prompt reached the learner, for the learning record: see `ShownAs`. */
export function shownAsOf(state: Pick<SessionState, "current" | "scripts">): ShownAs {
	const item = state.current;
	if (item.type === "kanji" || item.type === "pair") return item.type;
	return state.scripts.includes("hiragana") && state.scripts.includes("katakana")
		? "mixed"
		: item.type;
}
