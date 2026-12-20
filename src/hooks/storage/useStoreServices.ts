import { useEffect, useState } from "react";
import { capabilities } from "@/lib/platform/platform";
import { type DatabaseProblem, databaseStatus, openLearningStore } from "@/lib/storage/database";
import type { LearningStore } from "@/lib/storage/learningStore";

/** What a page gets: still opening, impossible to open, or ready with what `R` adds. */
export type StoreServices<R> =
	| { state: "loading" }
	| { state: "unavailable"; problem: DatabaseProblem }
	| ({
			state: "ready";
			/** False in the browser demo, where the data lasts only until the page closes. */
			persistent: boolean;
	  } & R);

/**
 * The shared loading logic behind `useCardServices` and `useTextServices`, so the browser and
 * the app paths cannot drift apart between the two.
 *
 * In the desktop and Android apps (`capabilities().history`) it opens the local learning database
 * (creating it if there was none, because saving needs it whether or not history is recorded) and
 * answers "loading" until then, then `fromStore(store)`, or "unavailable" with the reason when the
 * database cannot be opened. In the browser it is ready at once with `inMemory()`.
 *
 * Pass module-level functions, so the effect runs once per mount.
 */
export function useStoreServices<R>(
	fromStore: (store: LearningStore) => R,
	inMemory: () => R,
): StoreServices<R> {
	const persistent = capabilities().history;
	const [services, setServices] = useState<StoreServices<R>>(() => {
		if (persistent) return { state: "loading" };
		return { state: "ready", persistent: false, ...inMemory() };
	});
	useEffect(() => {
		if (!persistent) return;
		let cancelled = false;
		void openLearningStore().then((store) => {
			if (cancelled) return;
			if (store) {
				setServices({ state: "ready", persistent: true, ...fromStore(store) });
				return;
			}
			const status = databaseStatus();
			setServices({
				state: "unavailable",
				problem: status.state === "unavailable" ? status.problem : "unreachable",
			});
		});
		return () => {
			cancelled = true;
		};
	}, [persistent, fromStore]);
	return services;
}
