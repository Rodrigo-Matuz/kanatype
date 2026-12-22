import { useEffect, useRef } from "react";
import { promptKey, scriptCredits } from "@/lib/adaptive/keys";
import {
	type AnswerFormat,
	type Progress,
	type QuestionResult,
	recordResult,
	type ShownAs,
} from "@/lib/adaptive/model";

import {
	createProgressSaver,
	localProgressStore,
	type ProgressStore,
} from "@/lib/adaptive/storage";
import { adaptiveMode, readPreference } from "@/lib/core/preferences";
import { onBeforeUpdate } from "@/lib/update/updater";
import type { JapaneseItem } from "@/types";

type Question = {
	item: JapaneseItem;
	format: AnswerFormat | null;
	wrongAnswers: string[];
	partners: Set<string>;
	hinted: boolean;
	review: boolean;
	shownAs: ShownAs | undefined;
	timing: Timing | null;
	done: boolean;
};

/** How long the question took, with the time the page was hidden left out. */
export type Timing = {
	responseMs: number | null;
	activeMs: number;
	/** For speed tracking (see `QuestionResult`). */
	timed?: boolean;
	speedMs?: number | null;
	reading?: boolean;
};

/**
 * Records one question at a time for `useProgress`: `begin` when it is shown, `wrong` and `hint`
 * while it is answered, `end` when it is finished. Calls for a question that is already
 * finished, or for none, are ignored; `reset` deletes all stored progress.
 */
export type ProgressTracker = {
	/** Current progress snapshot (read by the adaptive picker and distractor builder). */
	progress(): Progress;
	/** Starts tracking a newly shown question; an unfinished previous one is abandoned. */
	begin(item: JapaneseItem, review?: boolean, shownAs?: ShownAs): void;
	wrong(answer: string, format: AnswerFormat, partners: readonly string[]): void;
	hint(): void;
	end(outcome: "correct" | "skipped", format: AnswerFormat, timing?: Timing): void;
	reset(): void;
};

const defaultStore = localProgressStore();

/**
 * Records how every question goes, in both typing and choice mode, and persists it. Nothing here
 * is shown to the learner: the adaptive picker and distractor builder read it in the background.
 */
export function useProgress(
	store: ProgressStore = defaultStore,
	now: () => number = Date.now,
	/** Told about every finished question, after the model has it (the history recorder). */
	onResult?: (result: QuestionResult) => void,
): ProgressTracker {
	const resultSink = useRef(onResult);
	resultSink.current = onResult;
	const state = useRef<{
		progress: Progress;
		question: Question | null;
		saver: ReturnType<typeof createProgressSaver> | null;
	} | null>(null);
	if (state.current === null)
		state.current = { progress: store.load(), question: null, saver: null };

	const tracker = useRef<ProgressTracker | null>(null);
	if (tracker.current === null) {
		const s = state.current;
		const save = () => {
			s.saver ??= createProgressSaver(store);
			s.saver.schedule(s.progress);
		};
		const finish = (outcome: QuestionResult["outcome"], format: AnswerFormat | null) => {
			const question = s.question;
			if (!question || question.done) return;
			question.done = true;
			const result: QuestionResult = {
				key: promptKey(question.item),
				format: question.format ?? format ?? "type",
				outcome,
				wrongAnswers: question.wrongAnswers,
				hinted: question.hinted,
				review: question.review,
				partners: [...question.partners],
				at: now(),
				shownAs: question.shownAs,
				responseMs: question.timing?.responseMs ?? null,
				activeMs: question.timing?.activeMs ?? 0,
				timed: question.timing?.timed === true,
				speedMs: question.timing?.speedMs ?? null,
				reading: question.timing?.reading === true,
				credits: scriptCredits(question.item),
			};
			s.progress = recordResult(
				s.progress,
				result,
				Math.random,
				readPreference(adaptiveMode),
			);
			save();
			try {
				resultSink.current?.(result);
			} catch {
				/* Recording history must never get in the way of practice. */
			}
		};
		tracker.current = {
			progress: () => s.progress,
			begin(item, review = false, shownAs) {
				if (s.question?.item === item && !s.question.done) return;
				finish("abandoned", null);
				s.question = {
					item,
					format: null,
					wrongAnswers: [],
					partners: new Set(),
					hinted: false,
					review,
					shownAs,
					timing: null,
					done: false,
				};
			},
			wrong(answer, format, partners) {
				const question = s.question;
				if (!question || question.done) return;
				question.format ??= format;
				question.wrongAnswers.push(answer);
				for (const partner of partners) question.partners.add(partner);
			},
			hint() {
				if (s.question && !s.question.done) s.question.hinted = true;
			},
			end(outcome, format, timing) {
				if (s.question && !s.question.done) {
					s.question.format ??= format;
					if (timing) s.question.timing = timing;
				}
				finish(outcome, format);
			},
			reset() {
				s.saver?.cancel();
				store.clear();
				s.progress = store.load();
				if (s.question) s.question.done = true;
			},
		};
	}

	// An installer may close the app (Windows does as it starts): save pending progress first.
	useEffect(() => onBeforeUpdate(() => state.current?.saver?.flush()), []);

	useEffect(
		() => () => {
			state.current?.saver?.dispose();
			if (state.current) state.current.saver = null;
		},
		[],
	);

	return tracker.current;
}
