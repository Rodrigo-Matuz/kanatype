import {
	AFK_MS,
	addTime,
	isSlow,
	parseTimed,
	SPEED_KINDS,
	type SpeedKind,
	speedKindOf,
	type Timed,
} from "./speed";

/**
 * Per-prompt learning state, updated after every question in either answer mode.
 * Pure and platform-neutral (no DOM, no storage) so browser, desktop and mobile builds share it.
 *
 * Two knowledge estimates per prompt, updated with Bayesian Knowledge Tracing (guess/slip):
 * - `recognize`: can pick the answer among options. Raised by first-try choice successes.
 * - `recall`: can produce the answer from memory. Raised ONLY by first-try typed successes,
 *   because picking 1 of 4 (or 9) can be a guess or an elimination, never proof of knowing.
 * Forgetting between sessions follows the FSRS power curve R = (1 + 19/81 · t/S)^-0.5 with a
 * stability S (days) that only spaced, typed successes grow.
 * See docs/ADAPTIVE_PRACTICE_PLAN.md for sources and rationale.
 */

export type AnswerFormat = "type" | "choice-4" | "choice-9";

/**
 * How hard the adaptive practice leans on mistakes, chosen in Settings:
 * - `normal`: a miss comes back after a few questions, then further apart (`RELEARN_GAPS`), within a
 *   share of the session that shrinks while the learner is struggling.
 * - `aggressive`: a miss comes back at once or within two questions (`AGGRESSIVE_RETRY_GAPS`), and
 *   keeps coming back until it is answered right on the first try, with nothing capping how many
 *   misses are on the table. It is a strong likelihood, never a rule (see `pickAdaptive`).
 */
export type AdaptiveMode = "normal" | "aggressive";

/**
 * What the model knows about one prompt, kept per prompt key in `Progress.prompts`. `recognize` and
 * `recall` are probabilities from 0 to 1; `seen` counts finished questions, `lapses` counts failed
 * ones, and `step` is the index of the current relearning gap (`RELEARN_GAPS`).
 */
export type PromptStats = {
	recognize: number;
	recall: number;
	/** FSRS-style memory stability in days; 0 until the first typed success. */
	stability: number;
	seen: number;
	lapses: number;
	/** Question counter value when last asked (spacing inside a session). */
	lastSeen: number;
	/** Epoch ms when last asked (forgetting between sessions). */
	lastSeenAt: number;
	/** Epoch ms of the last typed first-try success (spacing for stability growth). */
	lastRecallAt: number;
	/** Question counter value when a relearning step is due, or null. */
	dueAt: number | null;
	step: number;
	/** Wrong answers given for this prompt (normalized label → count), most frequent kept. */
	confusions: Record<string, number>;
	/** Answer times with speed tracking on, per kind of question and answer format. */
	speed?: KindTimes;
	/** The last tracked answer was slow: while tracking is on, this prompt is drawn more often. */
	slow?: boolean;
};

/** Running averages of answer times, one per answer format. */
export type Times = Partial<Record<AnswerFormat, Timed>>;
/** The same, kept apart for each kind of question (see `speed.ts`). */
export type KindTimes = Partial<Record<SpeedKind, Times>>;

/**
 * One finished question in `Progress.recent`: the prompt key, whether it was a first-try success
 * (null when it was abandoned without an attempt), and whether it came from the review/contrast
 * path.
 */
export type RecentEntry = { key: string; firstTry: boolean | null; review: boolean };

/**
 * The whole adaptive-practice state, saved as JSON by a `ProgressStore` (`localProgressStore` uses
 * localStorage). Only `version: 1` is accepted when loading; any other version loads as empty
 * progress.
 */
export type Progress = {
	version: 1;
	/** Questions finished so far (the clock for in-session spacing). */
	counter: number;
	prompts: Record<string, PromptStats>;
	/** Contrast partners to ask soon (e.g. ぬ after typing its reading for め). */
	contrast: { key: string; dueAt: number }[];
	/** Last questions, newest last (exclusion window, review share, pacing). */
	recent: RecentEntry[];
	/** The learner's usual answer times while tracked, what "slow" is judged against. */
	speed?: KindTimes;
};

/**
 * What one finished question reports to `recordResult`. `at` is epoch ms. An "abandoned" question
 * counts as evidence only if a wrong answer or a hint came before it was left.
 */
export type QuestionResult = {
	key: string;
	format: AnswerFormat;
	outcome: "correct" | "skipped" | "abandoned";
	/** Wrong answers before the end, in order (typed text or picked option). */
	wrongAnswers: readonly string[];
	hinted: boolean;
	/** Picked by the review/contrast path rather than the weighted draw. */
	review: boolean;
	/** Prompts whose answer equals one of the wrong answers (contrast partners). */
	partners: readonly string[];
	at: number;
	/** What was on screen: one script, a pair, or one of two scripts drawn from a mixed pool. */
	shownAs?: ShownAs;
	/** Speed tracking was on for this question: its time counts (see `speed.ts`). */
	timed?: boolean;
	/** The time speed tracking judges, where it differs: up to the first keystroke when typing. */
	speedMs?: number | null;
	/** A kanji that asked for its reading: timed apart from its meaning. */
	reading?: boolean;
	/** Active time (hidden time left out) until the first answer, and until the question ended. */
	responseMs?: number | null;
	activeMs?: number;
	/** Other prompts this answer also counts for, and how much (a pair credits its two scripts). */
	credits?: readonly PromptCredit[];
};

/**
 * Which kind of prompt was on screen for a question (`QuestionResult.shownAs`): one script, a kana
 * pair, a kana from a mixed hiragana and katakana pool, or a kanji.
 */
export type ShownAs = "hiragana" | "katakana" | "pair" | "mixed" | "kanji";
/**
 * Another prompt that one answer also counts for (`QuestionResult.credits`). `weight` is the
 * fraction of a full answer's effect the prompt receives, such as `PAIR_CREDIT`.
 */
export type PromptCredit = { key: string; weight: number };

/**
 * How much a pair answer counts for each of its two scripts, against 1 for a single-script
 * answer: recognising either glyph is enough to get a pair right, so it is weaker evidence for
 * each one. Tunable.
 */
export const PAIR_CREDIT = 0.4;

/** The `recognize` estimate of a prompt that was never asked. */
export const PRIOR_RECOGNIZE = 0.3;
/**
 * The `recall` estimate of a prompt that was never asked; lower than `PRIOR_RECOGNIZE` because
 * producing an answer is harder than picking it.
 */
export const PRIOR_RECALL = 0.1;
/** Probability of a right answer without knowing it: chance plus elimination of obvious options. */
export const GUESS: Record<AnswerFormat, number> = { type: 0.02, "choice-9": 0.2, "choice-4": 0.4 };
const SLIP = { type: 0.08, choice: 0.05 };
const LEARN = 0.06;
/** Relearning steps, in questions, after a first-try failure. */
export const RELEARN_GAPS = [4, 10, 25] as const;
/**
 * How many questions later an aggressive miss is due, one of these picked at random: half the time
 * straight away, otherwise after one or two other questions.
 */
export const AGGRESSIVE_RETRY_GAPS = [0, 0, 1, 2] as const;
const RECENT_LIMIT = 20;
const CONFUSION_LIMIT = 5;
const DAY = 86_400_000;
/** Typed successes this far apart count as spaced retrieval (grow stability). */
const SPACED_MS = 8 * 3_600_000;

/**
 * Progress with no history: question counter 0 and no prompts, contrast partners or recent
 * questions.
 */
export function emptyProgress(): Progress {
	return { version: 1, counter: 0, prompts: {}, contrast: [], recent: [] };
}

/**
 * Stats for a prompt that was never asked: the prior estimates, no stability, `lastSeen` of -1
 * and no relearning step due.
 */
export function newStats(): PromptStats {
	return {
		recognize: PRIOR_RECOGNIZE,
		recall: PRIOR_RECALL,
		stability: 0,
		seen: 0,
		lapses: 0,
		lastSeen: -1,
		lastSeenAt: 0,
		lastRecallAt: 0,
		dueAt: null,
		step: 0,
		confusions: {},
	};
}

/** Bayesian Knowledge Tracing posterior for one observation, then the learning transition. */
export function bkt(prior: number, correct: boolean, guess: number, slip: number): number {
	const known = correct ? prior * (1 - slip) : prior * slip;
	const unknown = correct ? (1 - prior) * guess : (1 - prior) * (1 - guess);
	const posterior = known / (known + unknown);
	return clamp01(posterior + (1 - posterior) * LEARN);
}

/** FSRS-4.5 forgetting curve: probability of recall after `days` with stability `stability`. */
export function retrievability(days: number, stability: number): number {
	if (stability <= 0) return 1;
	return (1 + (19 / 81) * (Math.max(0, days) / stability)) ** -0.5;
}

/** Knowledge right now, after forgetting since the prompt was last seen. */
export function currentKnowledge(stats: PromptStats | undefined, now: number) {
	if (!stats) return { recognize: PRIOR_RECOGNIZE, recall: PRIOR_RECALL };
	const days = stats.lastSeenAt ? (now - stats.lastSeenAt) / DAY : 0;
	return {
		recall: stats.recall * retrievability(days, stats.stability),
		// Recognition fades more slowly than recall.
		recognize: stats.recognize * retrievability(days, Math.max(2, 2 * stats.stability)),
	};
}

/** How likely the learner is to fail this prompt now (0..1). Recognition alone counts for less. */
export function need(stats: PromptStats | undefined, now: number): number {
	const { recall, recognize } = currentKnowledge(stats, now);
	return clamp01(1 - Math.max(recall, 0.6 * recognize));
}

/**
 * The new stats of one prompt after a finished question, and whether it was a first-try success
 * (null when the question was abandoned without an attempt, so it says nothing either way).
 */
function updateStats(
	previous: PromptStats | undefined,
	result: QuestionResult,
	counter: number,
	lastSeen: number,
	random: () => number,
	mode: AdaptiveMode,
): { stats: PromptStats; firstTry: boolean | null } {
	const stats: PromptStats = previous
		? { ...previous, confusions: { ...previous.confusions } }
		: newStats();
	// Abandoned without an attempt (filters changed, page left): no evidence either way.
	const attempted =
		result.outcome !== "abandoned" || result.wrongAnswers.length > 0 || result.hinted;
	let firstTry: boolean | null = null;

	if (attempted) {
		const decayed = currentKnowledge(previous, result.at);
		stats.recall = decayed.recall;
		stats.recognize = decayed.recognize;
		firstTry =
			result.outcome === "correct" && result.wrongAnswers.length === 0 && !result.hinted;
		const typed = result.format === "type";
		const guess = GUESS[result.format];

		if (firstTry && typed) {
			stats.recall = bkt(stats.recall, true, guess, SLIP.type);
			stats.recognize = Math.max(stats.recognize, stats.recall);
			const spaced = !stats.lastRecallAt || result.at - stats.lastRecallAt >= SPACED_MS;
			if (stats.stability === 0) stats.stability = 1;
			else if (spaced) {
				const days = (result.at - stats.lastSeenAt) / DAY;
				const r = retrievability(days, stats.stability);
				// FSRS: harder (lower-R) successful retrievals strengthen memory more.
				stats.stability *= 1 + 27 * stats.stability ** -0.2 * (Math.exp(0.9 * (1 - r)) - 1);
			}
			stats.lastRecallAt = result.at;
		} else if (firstTry) {
			// Choice success: recognition evidence only. Recall is deliberately untouched.
			stats.recognize = bkt(stats.recognize, true, guess, SLIP.choice);
		} else {
			// Wrong first try, hint, or skip: evidence of not knowing in any format.
			stats.recall = bkt(stats.recall, false, GUESS.type, SLIP.type);
			// A typing failure says less about recognition than a choice failure does.
			stats.recognize = bkt(stats.recognize, false, guess, typed ? 0.3 : SLIP.choice);
			stats.recall = Math.min(stats.recall, stats.recognize);
			stats.lapses += 1;
			if (stats.stability > 0) stats.stability = Math.max(0.25, stats.stability * 0.3);
		}

		if (mode === "aggressive") {
			// A miss is due again almost at once, however many times it has been missed, and one
			// first-try success is what ends it (no further steps to climb).
			if (!firstTry) {
				stats.step = 0;
				stats.dueAt = counter + retryGap(random);
			} else {
				stats.step = 0;
				stats.dueAt = null;
			}
		} else if (!firstTry) {
			// Relearning steps: failures come back after a few questions, then further apart.
			// Leeches (4+ lapses) restart one step further out: drilling the same miss every few
			// questions stops helping and gets noticeable; contrast and distractors take over.
			stats.step = stats.lapses >= 4 ? 1 : 0;
			stats.dueAt = counter + RELEARN_GAPS[stats.step] + jitter(random);
		} else if (stats.dueAt !== null) {
			stats.step += 1;
			stats.dueAt =
				stats.step < RELEARN_GAPS.length
					? counter + RELEARN_GAPS[stats.step] + jitter(random)
					: null;
			if (stats.dueAt === null) stats.step = 0;
		}

		for (const answer of result.wrongAnswers) {
			const label = answer.trim().toLowerCase();
			if (label) stats.confusions[label] = (stats.confusions[label] ?? 0) + 1;
		}
		stats.confusions = Object.fromEntries(
			Object.entries(stats.confusions)
				.sort((a, b) => b[1] - a[1])
				.slice(0, CONFUSION_LIMIT),
		);
	}

	stats.seen += 1;
	stats.lastSeen = lastSeen;
	stats.lastSeenAt = result.at;
	return { stats, firstTry };
}

/** Applies one finished question. Returns a new Progress (inputs are not mutated). */
export function recordResult(
	progress: Progress,
	result: QuestionResult,
	random: () => number = Math.random,
	mode: AdaptiveMode = "normal",
): Progress {
	const counter = progress.counter + 1;
	const { stats, firstTry } = updateStats(
		progress.prompts[result.key],
		result,
		counter,
		progress.counter,
		random,
		mode,
	);
	// Speed tracking: only a right first answer is timed. Knowledge is left as it is.
	let speed = progress.speed;
	const ms = result.speedMs ?? result.responseMs ?? 0;
	if (result.timed && firstTry && ms > 0 && ms <= AFK_MS) {
		const kind = speedKindOf(result.key, result.reading === true);
		stats.slow = isSlow(ms, speed?.[kind]?.[result.format]);
		stats.speed = addKindTime(stats.speed, kind, result.format, ms);
		speed = addKindTime(speed, kind, result.format, ms);
	}
	const prompts = { ...progress.prompts, [result.key]: stats };
	// An answer that counts for other prompts too (a pair is both its hiragana and its katakana)
	// moves them part of the way, and only when there was an attempt to learn from.
	if (firstTry !== null) {
		for (const credit of result.credits ?? []) {
			if (credit.key === result.key) continue;
			prompts[credit.key] = partialStats(
				prompts[credit.key],
				updateStats(
					prompts[credit.key],
					{ ...result, key: credit.key },
					counter,
					progress.counter,
					random,
					mode,
				).stats,
				credit.weight,
				result.at,
			);
		}
	}

	const contrast = progress.contrast.filter((entry) => entry.key !== result.key);
	for (const partner of result.partners) {
		if (partner === result.key || contrast.some((entry) => entry.key === partner)) continue;
		// A look-alike the learner picked by mistake: soon, and sooner still when aggressive.
		const wait =
			mode === "aggressive" ? 1 + Math.floor(random() * 2) : 2 + Math.floor(random() * 3);
		contrast.push({ key: partner, dueAt: counter + wait });
	}

	return {
		version: 1,
		counter,
		prompts,
		contrast: contrast.slice(-10),
		recent: [...progress.recent, { key: result.key, firstTry, review: result.review }].slice(
			-RECENT_LIMIT,
		),
		...(speed ? { speed } : {}),
	};
}

/**
 * Moves a prompt's knowledge `weight` of the way from what it was (after forgetting) to what a
 * full answer would have made it. Counters, relearning steps and confusions stay as they were:
 * those belong to a question actually asked about this prompt.
 */
function partialStats(
	previous: PromptStats | undefined,
	full: PromptStats,
	weight: number,
	at: number,
): PromptStats {
	const before = previous ?? newStats();
	const decayed = currentKnowledge(previous, at);
	const towards = (from: number, to: number) => from + weight * (to - from);
	return {
		...before,
		recall: clamp01(towards(decayed.recall, full.recall)),
		recognize: clamp01(towards(decayed.recognize, full.recognize)),
		stability: towards(before.stability, full.stability),
		lastRecallAt: Math.max(full.lastRecallAt, before.lastRecallAt),
		lastSeenAt: at,
	};
}

/** How many questions later an aggressive miss is due: one of `AGGRESSIVE_RETRY_GAPS`, drawn with `random`. */
function retryGap(random: () => number): number {
	return AGGRESSIVE_RETRY_GAPS[Math.floor(random() * AGGRESSIVE_RETRY_GAPS.length)] ?? 0;
}

/**
 * A whole number from -2 to 2 drawn with `random` (a function returning [0, 1)), added to a
 * relearning gap.
 */
function jitter(random: () => number): number {
	return Math.floor(random() * 5) - 2;
}

/** `value` limited to the range 0 to 1. */
function clamp01(value: number): number {
	return Math.min(1, Math.max(0, value));
}

/** Type guard for a number that is not NaN or infinite. */
const isFiniteNumber = (value: unknown): value is number =>
	typeof value === "number" && Number.isFinite(value);

/** Validates persisted progress; anything malformed is dropped rather than trusted. */
export function parseProgress(value: unknown): Progress {
	const progress = emptyProgress();
	if (typeof value !== "object" || value === null) return progress;
	const raw = value as Partial<Record<keyof Progress, unknown>>;
	if (raw.version !== 1) return progress;
	if (isFiniteNumber(raw.counter) && raw.counter >= 0) progress.counter = Math.floor(raw.counter);
	if (typeof raw.prompts === "object" && raw.prompts !== null) {
		for (const [key, entry] of Object.entries(raw.prompts)) {
			const stats = parseStats(entry);
			if (stats) progress.prompts[key] = stats;
		}
	}
	if (Array.isArray(raw.contrast)) {
		progress.contrast = raw.contrast.filter(
			(entry): entry is { key: string; dueAt: number } =>
				typeof entry?.key === "string" && isFiniteNumber(entry?.dueAt),
		);
	}
	if (Array.isArray(raw.recent)) {
		progress.recent = raw.recent
			.filter(
				(entry): entry is RecentEntry =>
					typeof entry?.key === "string" &&
					(entry.firstTry === null || typeof entry.firstTry === "boolean") &&
					typeof entry.review === "boolean",
			)
			.slice(-RECENT_LIMIT);
	}
	const speed = parseKindTimes(raw.speed);
	if (speed) progress.speed = speed;
	return progress;
}

/**
 * One persisted prompt entry checked: null if a numeric field is missing or not finite, or if
 * `dueAt` is neither a number nor null. Knowledge values are clamped to 0..1, stability to 0 or
 * more, and confusion counts that are not positive numbers are dropped.
 */
function parseStats(value: unknown): PromptStats | null {
	if (typeof value !== "object" || value === null) return null;
	const raw = value as Record<string, unknown>;
	const numbers = [
		"recognize",
		"recall",
		"stability",
		"seen",
		"lapses",
		"lastSeen",
		"lastSeenAt",
		"lastRecallAt",
		"step",
	] as const;
	if (!numbers.every((field) => isFiniteNumber(raw[field]))) return null;
	if (raw.dueAt !== null && !isFiniteNumber(raw.dueAt)) return null;
	const confusions: Record<string, number> = {};
	if (typeof raw.confusions === "object" && raw.confusions !== null) {
		for (const [label, count] of Object.entries(raw.confusions)) {
			if (isFiniteNumber(count) && count > 0) confusions[label] = count;
		}
	}
	return {
		recognize: clamp01(raw.recognize as number),
		recall: clamp01(raw.recall as number),
		stability: Math.max(0, raw.stability as number),
		seen: raw.seen as number,
		lapses: raw.lapses as number,
		...(parseKindTimes(raw.speed) ? { speed: parseKindTimes(raw.speed) } : {}),
		...(raw.slow === true ? { slow: true } : {}),
		lastSeen: raw.lastSeen as number,
		lastSeenAt: raw.lastSeenAt as number,
		lastRecallAt: raw.lastRecallAt as number,
		dueAt: raw.dueAt as number | null,
		step: raw.step as number,
		confusions,
	};
}

/** The averages with one more answer time of this kind and format in them. */
function addKindTime(
	times: KindTimes | undefined,
	kind: SpeedKind,
	format: AnswerFormat,
	ms: number,
): KindTimes {
	return {
		...times,
		[kind]: { ...times?.[kind], [format]: addTime(times?.[kind]?.[format], ms) },
	};
}

/** The stored averages of every kind that are well formed, or undefined when there are none. */
function parseKindTimes(value: unknown): KindTimes | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const times: KindTimes = {};
	for (const kind of SPEED_KINDS) {
		const parsed = parseTimes((value as Record<string, unknown>)[kind]);
		if (parsed) times[kind] = parsed;
	}
	return Object.keys(times).length > 0 ? times : undefined;
}

/** The stored answer-time averages that are well formed, or undefined when there are none. */
function parseTimes(value: unknown): Times | undefined {
	if (typeof value !== "object" || value === null) return undefined;
	const times: Times = {};
	for (const format of ["type", "choice-4", "choice-9"] as const) {
		const timed = parseTimed((value as Record<string, unknown>)[format]);
		if (timed) times[format] = timed;
	}
	return Object.keys(times).length > 0 ? times : undefined;
}
