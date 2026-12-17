import { useEffect, useState } from "react";
import { type CardLibrary, createMemoryCardLibrary } from "@/lib/cards/library";
import { capabilities } from "@/lib/platform";
import type { CardReviewLog } from "@/lib/storage/cardReviewLog";
import { type DatabaseProblem, databaseStatus, openLearningStore } from "@/lib/storage/database";

export type CardServices =
	| { state: "loading" }
	| { state: "unavailable"; problem: DatabaseProblem }
	| {
			state: "ready";
			library: CardLibrary;
			/** Answers to cards, for Results; null in the browser demo. */
			reviews: CardReviewLog | null;
			/** False in the browser demo, where cards last only until the page closes. */
			persistent: boolean;
	  };

/** The browser demo's library lives for the page's lifetime, across visits to this page. */
let memoryLibrary: CardLibrary | null = null;

/** The browser demo's library, so a test can change it from outside the page (tests). */
export function memoryCardLibraryForTests(): CardLibrary {
	memoryLibrary ??= createMemoryCardLibrary();
	return memoryLibrary;
}

/** Starts the browser demo's library over (tests). */
export function resetMemoryCardLibraryForTests() {
	memoryLibrary = null;
}

/**
 * The learner's cards: in the local database in the desktop and Android apps, in memory in the
 * browser. Opening the database here creates it if there was none, because saving a card needs it
 * whether or not history is recorded.
 */
export function useCardServices(): CardServices {
	const persistent = capabilities().history;
	const [services, setServices] = useState<CardServices>(() => {
		if (persistent) return { state: "loading" };
		memoryLibrary ??= createMemoryCardLibrary();
		return { state: "ready", library: memoryLibrary, reviews: null, persistent: false };
	});
	useEffect(() => {
		if (!persistent) return;
		let cancelled = false;
		void openLearningStore().then((store) => {
			if (cancelled) return;
			if (store) {
				setServices({
					state: "ready",
					library: store.cards,
					reviews: store.cardReviews,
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
