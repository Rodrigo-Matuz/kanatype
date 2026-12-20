import type { QuestionResult } from "@/lib/adaptive/model";
import { newId } from "@/lib/core/id";
import type { AttemptRecord, LearningStore, Platform, SessionRecord } from "./learningStore";

/** What practice was set to when a session started. */
export type SessionContext = {
	scripts: string;
	kanaMode: string;
	format: string;
	jlptLevel: number;
	jlptScope: string;
	language: string;
};

/**
 * What `createRecorder` returns. `record` and `setContext` never wait for the database; answers are
 * buffered and written in batches.
 */
export type Recorder = {
	/** The settings the next session will start with. */
	setContext(context: SessionContext): void;
	/** One finished question. Never throws and never waits. */
	record(result: QuestionResult): void;
	/** Writes what is buffered now. Resolves when done, also when it failed. */
	flush(): Promise<void>;
	/** Flushes and stops the timers and listeners. */
	dispose(): Promise<void>;
	/** True once writing has failed repeatedly and recording was switched off. */
	failed(): boolean;
};

/**
 * What `createRecorder` needs: a way to get the store and the platform. `flushDelayMs` (default
 * 3000), `maxBuffered` (default 20) and `sessionGapMs` (default `SESSION_GAP_MS`) tune the timing.
 */
export type RecorderOptions = {
	/** The store, or null when the database is unavailable (nothing is recorded then). */
	getStore: () => Promise<LearningStore | null>;
	platform: Platform;
	uuid?: () => string;
	/** Buffered answers are written after this long, or at this many answers, or when hidden. */
	flushDelayMs?: number;
	maxBuffered?: number;
	/** A pause longer than this ends the session; the next answer starts a new one. */
	sessionGapMs?: number;
	onFailure?: (error: unknown) => void;
};

/** A question left open this long counts for this long: leaving a window open is not practice. */
export const MAX_ACTIVE_MS = 120_000;
/**
 * A pause between answers longer than this, 5 minutes in milliseconds, ends the session in the
 * history; the next answer starts a new one.
 */
export const SESSION_GAP_MS = 5 * 60_000;
const MAX_FAILURES = 3;

/**
 * Turns finished questions into attempt records and sessions and writes them in batches, so
 * typing never waits for the database. A failed write is retried with the next batch; after
 * three failures in a row recording stops and `onFailure` is told, while practice carries on.
 */
export function createRecorder(options: RecorderOptions): Recorder {
	const uuid = options.uuid ?? newId;
	const flushDelay = options.flushDelayMs ?? 3000;
	const maxBuffered = options.maxBuffered ?? 20;
	const gap = options.sessionGapMs ?? SESSION_GAP_MS;

	let context: SessionContext = {
		scripts: "hiragana",
		kanaMode: "mixed",
		format: "type",
		jlptLevel: 5,
		jlptScope: "through",
		language: "en",
	};
	let current: SessionRecord | null = null;
	let lastAt = 0;
	let streak = 0;
	let attempts: AttemptRecord[] = [];
	const touched = new Map<string, SessionRecord>();
	let timer: ReturnType<typeof setTimeout> | null = null;
	let chain: Promise<void> = Promise.resolve();
	let failures = 0;
	let stopped = false;

	const clearTimer = () => {
		if (timer !== null) clearTimeout(timer);
		timer = null;
	};

	function write(): Promise<void> {
		clearTimer();
		const batch = { sessions: [...touched.values()].map((s) => ({ ...s })), attempts };
		if (batch.sessions.length === 0 && batch.attempts.length === 0) return chain;
		touched.clear();
		attempts = [];
		chain = chain.then(async () => {
			try {
				const store = await options.getStore();
				if (!store) {
					stopped = true; // no database: nothing can be recorded
					return;
				}
				await store.record(batch);
				failures = 0;
			} catch (error) {
				failures += 1;
				// Keep what was not written for the next try, oldest first.
				attempts = [...batch.attempts, ...attempts];
				for (const session of batch.sessions)
					if (!touched.has(session.id)) touched.set(session.id, session);
				if (failures >= MAX_FAILURES) {
					stopped = true;
					attempts = [];
					touched.clear();
					options.onFailure?.(error);
				}
			}
		});
		return chain;
	}

	function schedule() {
		if (attempts.length >= maxBuffered) void write();
		else if (timer === null) timer = setTimeout(() => void write(), flushDelay);
	}

	const onHidden = () => {
		if (globalThis.document?.visibilityState !== "visible") void write();
	};
	const onPageHide = () => void write();
	globalThis.document?.addEventListener?.("visibilitychange", onHidden);
	globalThis.addEventListener?.("pagehide", onPageHide);

	return {
		setContext(next) {
			context = next;
		},
		record(result) {
			if (stopped) return;
			// A question left unanswered and unhinted says nothing about the learner.
			const attempted =
				result.outcome !== "abandoned" || result.wrongAnswers.length > 0 || result.hinted;
			if (!attempted) return;
			const at = result.at;
			if (!current || at - lastAt > gap) {
				current = {
					id: uuid(),
					kind: "practice",
					startedAt: at,
					endedAt: at,
					activeMs: 0,
					scripts: context.scripts,
					kanaMode: context.kanaMode,
					format: context.format,
					jlptLevel: context.jlptLevel,
					jlptScope: context.jlptScope,
					language: context.language,
					platform: options.platform,
					answered: 0,
					firstTryCorrect: 0,
					bestStreak: 0,
				};
				streak = 0;
			}
			const firstTry =
				result.outcome === "abandoned"
					? false
					: result.outcome === "correct" &&
						result.wrongAnswers.length === 0 &&
						!result.hinted;
			const activeMs = Math.min(MAX_ACTIVE_MS, Math.max(0, result.activeMs ?? 0));
			const responseMs =
				result.responseMs == null
					? null
					: Math.min(MAX_ACTIVE_MS, Math.max(0, result.responseMs));
			attempts.push({
				id: uuid(),
				sessionId: current.id,
				at,
				promptKey: result.key,
				shownAs: result.shownAs ?? "hiragana",
				format: result.format,
				outcome: result.outcome,
				firstTry,
				wrongCount: result.wrongAnswers.length,
				wrongLabels: [...result.wrongAnswers],
				hinted: result.hinted,
				responseMs,
				activeMs,
			});
			current.answered += 1;
			current.activeMs += activeMs;
			current.endedAt = at;
			if (firstTry) {
				current.firstTryCorrect += 1;
				streak += 1;
				current.bestStreak = Math.max(current.bestStreak, streak);
			} else {
				streak = 0;
			}
			lastAt = at;
			touched.set(current.id, current);
			schedule();
		},
		flush: () => write(),
		async dispose() {
			globalThis.document?.removeEventListener?.("visibilitychange", onHidden);
			globalThis.removeEventListener?.("pagehide", onPageHide);
			await write();
			stopped = true;
		},
		failed: () => stopped && failures >= MAX_FAILURES,
	};
}
