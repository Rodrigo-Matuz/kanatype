import { useEffect, useRef } from "react";
import type { QuestionResult } from "@/lib/adaptive/model";
import { localProgressStore } from "@/lib/adaptive/storage";
import { capabilities } from "@/lib/platform";
import { recordHistory, usePreference } from "@/lib/preferences";
import { seedBaselinesOnce } from "@/lib/storage/baselines";
import { openLearningStore, reportDatabaseFailure } from "@/lib/storage/database";
import type { Platform } from "@/lib/storage/learningStore";
import { createRecorder, type Recorder, type SessionContext } from "@/lib/storage/recorder";
import { onBeforeUpdate } from "@/lib/update/updater";

export type HistorySink = {
	record(result: QuestionResult): void;
	setContext(context: SessionContext): void;
};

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
		if (!enabled) return;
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
		return () => {
			stopWaiting();
			live.current.recorder = null;
			void recorder.dispose();
		};
	}, [enabled]);

	return sink.current;
}
