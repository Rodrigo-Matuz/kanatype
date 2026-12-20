import { useEffect, useRef } from "react";
import type { QuestionResult } from "@/lib/adaptive/model";
import { localProgressStore } from "@/lib/adaptive/storage";
import { recordHistory, usePreference } from "@/lib/core/preferences";
import { onBeforeClose } from "@/lib/platform/closeFlush";
import { capabilities } from "@/lib/platform/platform";
import { seedBaselinesOnce } from "@/lib/storage/baselines";
import {
	openLearningStore,
	reportDatabaseFailure,
	useDatabaseStatus,
} from "@/lib/storage/database";
import type { Platform } from "@/lib/storage/learningStore";
import { createRecorder, type Recorder, type SessionContext } from "@/lib/storage/recorder";
import { onBeforeUpdate } from "@/lib/update/updater";

/**
 * Where practice sends what should reach the history database: `record` gets each finished
 * question and `setContext` the current practice settings stored with it. Both do nothing while
 * history is off or unavailable.
 */
export type HistorySink = {
	record(result: QuestionResult): void;
	setContext(context: SessionContext): void;
};

/** The kind of build running: the Android app, the desktop app or the web. */
function platform(): Platform {
	const caps = capabilities();
	return caps.androidApp ? "android" : caps.desktopApp ? "desktop" : "web";
}

/**
 * Feeds finished questions to the history database while "Record practice history" is on, in the
 * desktop and Android apps. The returned object is stable: it quietly does nothing when history
 * is off or unavailable, so practice never depends on it.
 */
export function useLearningRecorder(): HistorySink {
	const [wanted] = usePreference(recordHistory);
	const enabled = wanted && capabilities().history;
	// While the database is unusable nothing is recorded; once it works again (retry, or a new
	// history after a reset) a fresh recorder takes over, since a stopped one never restarts.
	const broken = useDatabaseStatus().state === "unavailable";
	const live = useRef<{ recorder: Recorder | null; context: SessionContext | null }>({
		recorder: null,
		context: null,
	});
	const sink = useRef<HistorySink>({
		record: (result) => live.current.recorder?.record(result),
		setContext: (context) => {
			live.current.context = context;
			live.current.recorder?.setContext(context);
		},
	});

	useEffect(() => {
		if (!enabled || broken) return;
		// What the model knows right now is the "before history" baseline, taken once.
		const known = localProgressStore().load();
		openLearningStore()
			.then((store) => (store ? seedBaselinesOnce(store, known) : false))
			.catch(() => false);
		const recorder = createRecorder({
			getStore: () => openLearningStore(),
			platform: platform(),
			onFailure: reportDatabaseFailure,
		});
		if (live.current.context) recorder.setContext(live.current.context);
		live.current.recorder = recorder;
		// An installer may close the app as it starts: write what is buffered first.
		const stopWaiting = onBeforeUpdate(() => void recorder.flush());
		// Closing the window waits for the write; otherwise answers from the last seconds are lost.
		const stopClosing = onBeforeClose(() => recorder.flush());
		return () => {
			stopWaiting();
			stopClosing();
			live.current.recorder = null;
			void recorder.dispose();
		};
	}, [enabled, broken]);

	return sink.current;
}
