import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { getPracticePool, type PracticeSelection } from "@/data/practice-pool";
import { useLanguage } from "@/i18n/LanguageProvider";
import { answerOwners } from "@/lib/adaptive/keys";
import { pickAdaptive } from "@/lib/adaptive/picker";
import { AFK_MS } from "@/lib/adaptive/speed";
import {
	adaptiveMode,
	answerSettings as answerSettingsPreference,
	kanaMode as kanaModePreference,
	practiceSelection as practiceSelectionPreference,
	readPreference,
	usePreference,
} from "@/lib/core/preferences";
import type { AnswerSettings } from "@/lib/practice/choices";
import { formatOf, type KanaMode } from "@/lib/practice/modes";
import {
	ADVANCE_DELAY_MS,
	activeMs,
	activityOf,
	questionKeyOf,
	reduceSession,
	type SessionDeps,
	type SessionEvent,
	type SessionState,
	shownAsOf,
	startSession,
} from "@/lib/practice/session";
import type { ScriptType } from "@/types";
import type { HistorySink } from "../storage/useLearningRecorder";
import type { ProgressTracker } from "./useProgress";

const allScripts: ScriptType[] = ["hiragana", "katakana", "kanji"];

/**
 * Runs the practice session: the pure reducer in `lib/practice/session.ts`, plus the parts that
 * touch the outside world: the advance timer, the progress tracker, the stored preferences and
 * page visibility. It lives above the routes, so the session survives a visit to Settings.
 * `onPractice` is whether the practice page is on screen.
 */
export function usePracticeSession(
	tracker: ProgressTracker,
	onPractice: boolean,
	history?: Pick<HistorySink, "setContext">,
) {
	const { language } = useLanguage();
	const [selection, setSelection] = usePreference(practiceSelectionPreference);
	const [answerSettings, setAnswerSettings] = usePreference(answerSettingsPreference);
	const [kanaMode, setKanaMode] = usePreference(kanaModePreference);
	const format = formatOf(answerSettings);
	// Meanings need a translation, so the pool follows the app's language; readings do not, so
	// then every kanji of the level is on offer in any language.
	const poolLanguage = answerSettings.kanji === "meaning" ? language : "en";
	// Speed tracking is never stored: it is off when the app starts, and on only while asked for.
	const [speedTracking, setSpeedTracking] = useState(false);
	const speed = useRef(false);
	speed.current = speedTracking;

	const deps = useMemo<SessionDeps>(
		() => ({
			pool: getPracticePool,
			pick: (pool, previous) =>
				pickAdaptive(
					pool,
					tracker.progress(),
					previous,
					Date.now(),
					Math.random,
					readPreference(adaptiveMode),
					speed.current,
				),
		}),
		[tracker],
	);

	// The state is kept in a ref and changed synchronously, so two events in one tick (a double
	// tap on a correct answer) see each other, and the reducer runs exactly once per event.
	const state = useRef<SessionState | null>(null);
	const [, render] = useReducer((count: number) => count + 1, 0);
	if (state.current === null) {
		state.current = startSession(
			{
				scripts: ["hiragana"],
				selection,
				language: poolLanguage,
				kanaMode,
				format,
				at: Date.now(),
			},
			deps,
		);
	}
	const dispatch = useCallback(
		(event: SessionEvent) => {
			if (state.current === null) return;
			state.current = reduceSession(state.current, event, deps);
			render();
		},
		[deps],
	);
	const current = state.current;

	// What a history session would start with, kept current for the recorder.
	const scriptList = current.scripts.join(",");
	useEffect(() => {
		history?.setContext({
			scripts: scriptList,
			kanaMode,
			format,
			jlptLevel: selection.level,
			jlptScope: selection.scope,
			language,
		});
	}, [history, scriptList, kanaMode, format, selection.level, selection.scope, language]);

	// When the learner was last known to be here, and how often they were taken to be away.
	const here = useRef(Date.now());
	const [answers, setAnswers] = useState(0);
	const [awayCount, setAwayCount] = useState(0);
	// When the first key of the current question's answer was pressed.
	const firstKey = useRef<{ serial: number; ms: number } | null>(null);
	// The question on screen when tracking was switched on was not started with it in mind.
	const untimed = useRef<number | null>(null);
	const goAway = useCallback(() => {
		speed.current = false;
		setSpeedTracking(false);
		setAwayCount((count) => count + 1);
	}, []);
	/** Whether tracking is on and the learner has not been away too long; switches it off if so. */
	const stillHere = () => {
		if (!speed.current) return false;
		if (Date.now() - here.current <= AFK_MS) return true;
		goAway();
		return false;
	};

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new question, a switch of the tracking and a return to the page all restart the clock
	useEffect(() => {
		here.current = Date.now();
	}, [current.serial, speedTracking, onPractice]);

	// biome-ignore lint/correctness/useExhaustiveDependencies: each question and each try starts the minute again
	useEffect(() => {
		if (!speedTracking || !onPractice || current.pendingAdvance) return;
		const timer = setTimeout(goAway, AFK_MS + 1 - (Date.now() - here.current));
		return () => clearTimeout(timer);
	}, [speedTracking, onPractice, current.pendingAdvance, current.serial, answers, goAway]);

	/** How long the prompt has been in front of the learner, and until their first answer. */
	const timing = () => {
		const live = state.current;
		if (live === null) return undefined;
		const active = activeMs(live, Date.now());
		const timed = stillHere() && live.serial !== untimed.current;
		const responseMs = live.responseMs ?? active;
		// A long meaning is not slow for being long: a typed answer is timed to its first key.
		const first = firstKey.current;
		const typedAt = format === "type" && first?.serial === live.serial ? first.ms : null;
		return {
			responseMs,
			activeMs: active,
			timed,
			speedMs: typedAt ?? responseMs,
			reading: answerSettings.kanji !== "meaning",
		};
	};

	const shownAs = shownAsOf(current);
	// biome-ignore lint/correctness/useExhaustiveDependencies: `serial` is a new question, even when it is the same prompt as the one before
	useEffect(() => {
		tracker.begin(current.current, current.review, shownAs);
	}, [tracker, current.current, current.review, shownAs, current.serial]);

	// A credited answer stays on screen briefly, then the next prompt follows.
	useEffect(() => {
		if (!current.pendingAdvance) return;
		const timer = setTimeout(
			() => dispatch({ type: "advance", at: Date.now() }),
			ADVANCE_DELAY_MS,
		);
		return () => clearTimeout(timer);
	}, [current.pendingAdvance, dispatch]);

	useEffect(() => {
		if (poolLanguage !== current.language)
			dispatch({ type: "language", language: poolLanguage, at: Date.now() });
	}, [poolLanguage, current.language, dispatch]);

	useEffect(() => {
		if (format !== current.format) dispatch({ type: "format", format, at: Date.now() });
	}, [format, current.format, dispatch]);

	useEffect(() => {
		if (!onPractice) dispatch({ type: "leave", at: Date.now() });
	}, [onPractice, dispatch]);

	useEffect(() => {
		const onVisibility = () =>
			dispatch({ type: document.hidden ? "hidden" : "visible", at: Date.now() });
		document.addEventListener("visibilitychange", onVisibility);
		return () => document.removeEventListener("visibilitychange", onVisibility);
	}, [dispatch]);

	const pool = useMemo(
		() => getPracticePool(current.scripts, selection, poolLanguage, kanaMode),
		[current.scripts, selection, poolLanguage, kanaMode],
	);

	const chooseScripts = (scripts: ScriptType[]) =>
		dispatch({ type: "scripts", scripts, at: Date.now() });

	return {
		item: current.current,
		scripts: current.scripts,
		selection,
		kanaMode,
		answerSettings,
		format,
		pool,
		completed: current.completed,
		streak: current.streak,
		questionKey: `${questionKeyOf(poolLanguage, current.current, selection)}-${answerSettings.kanji}-${current.serial}`,
		activity: activityOf(current),
		progress: () => tracker.progress(),
		speedTracking,
		/** Goes up each time tracking is switched off because nobody answered for a minute. */
		awayCount,
		setSpeedTracking(on: boolean) {
			untimed.current = current.serial;
			speed.current = on;
			setSpeedTracking(on);
		},

		toggleScript(script: ScriptType) {
			if (!current.scripts.includes(script))
				return chooseScripts([...current.scripts, script]);
			if (current.scripts.length > 1) {
				chooseScripts(current.scripts.filter((value) => value !== script));
			}
		},
		selectAllScripts: () => chooseScripts(allScripts),
		chooseSelection(next: PracticeSelection) {
			setSelection(next);
			dispatch({ type: "selection", selection: next, at: Date.now() });
		},
		chooseKanaMode(next: KanaMode) {
			setKanaMode(next);
			dispatch({ type: "kanaMode", kanaMode: next, at: Date.now() });
		},
		chooseAnswerSettings(next: AnswerSettings) {
			if (
				next.style === answerSettings.style &&
				next.choices === answerSettings.choices &&
				next.kanji === answerSettings.kanji
			)
				return;
			setAnswerSettings(next);
			dispatch({ type: "format", format: formatOf(next), at: Date.now() });
		},

		onCorrect() {
			if (state.current?.pendingAdvance) return;
			tracker.end("correct", format, timing());
			dispatch({ type: "correct", at: Date.now() });
		},
		onSkip() {
			tracker.end("skipped", format, timing());
			dispatch({ type: "skip", at: Date.now() });
		},
		onWrong(answer: string) {
			stillHere();
			here.current = Date.now();
			setAnswers((count) => count + 1);
			tracker.wrong(
				answer,
				format,
				answerOwners(answer, current.current, pool, language, answerSettings.kanji),
			);
			dispatch({ type: "wrong", at: Date.now() });
		},
		/** Something was typed into the answer field. */
		onTyping() {
			const live = state.current;
			if (live === null) return;
			here.current = Date.now();
			if (firstKey.current?.serial !== live.serial)
				firstKey.current = { serial: live.serial, ms: activeMs(live, Date.now()) };
		},
		onHint() {
			tracker.hint();
			dispatch({ type: "hint" });
		},
	};
}

/**
 * What `usePracticeSession` returns: the current item and the pool it comes from, the chosen
 * scripts and settings, the counters, and the handlers (`onCorrect`, `onSkip`, `onWrong`,
 * `onHint`, `choose...`) that the Practice page and its inputs call.
 */
export type PracticeSession = ReturnType<typeof usePracticeSession>;
