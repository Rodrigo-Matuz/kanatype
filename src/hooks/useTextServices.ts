import { useEffect, useState } from "react";
import { capabilities } from "@/lib/platform";
import type { ChallengeLog } from "@/lib/storage/challengeLog";
import { type DatabaseProblem, databaseStatus, openLearningStore } from "@/lib/storage/database";
import { createMemoryLibrary, type TextLibrary } from "@/lib/textTyping/library";

export type TextServices =
	| { state: "loading" }
	| { state: "unavailable"; problem: DatabaseProblem }
	| {
			state: "ready";
			library: TextLibrary;
			/** Where typing runs are written (only while history is on); null in the browser. */
			challenges: ChallengeLog | null;
			/** False in the browser demo, where texts last only until the page closes. */
			persistent: boolean;
	  };

/** The browser demo's library lives for the page's lifetime, across visits to this page. */
let memoryLibrary: TextLibrary | null = null;

/** The browser demo's library, so a test can change it from outside the page (tests). */
export function memoryTextLibraryForTests(): TextLibrary {
	memoryLibrary ??= createMemoryLibrary();
	return memoryLibrary;
}

/** Starts the browser demo's library over (tests). */
export function resetMemoryLibraryForTests() {
	memoryLibrary = null;
}

/**
 * The text library and the typing-run log: in the local database in the desktop and Android apps,
 * in memory in the browser. Opening the database here creates it if there was none, because
 * saving a text needs it, whether or not history is recorded.
 */
export function useTextServices(): TextServices {
	const persistent = capabilities().history;
	const [services, setServices] = useState<TextServices>(() => {
		if (persistent) return { state: "loading" };
		memoryLibrary ??= createMemoryLibrary();
		return { state: "ready", library: memoryLibrary, challenges: null, persistent: false };
	});
	useEffect(() => {
		if (!persistent) return;
		let cancelled = false;
		void openLearningStore().then((store) => {
			if (cancelled) return;
			if (store) {
				setServices({
					state: "ready",
					library: store.texts,
					challenges: store.challenges,
					persistent: true,
				});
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
	}, [persistent]);
	return services;
}
