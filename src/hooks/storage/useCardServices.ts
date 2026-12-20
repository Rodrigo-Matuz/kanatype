import { type CardLibrary, createMemoryCardLibrary } from "@/lib/cards/library";
import type { CardReviewLog } from "@/lib/storage/cardReviewLog";
import type { LearningStore } from "@/lib/storage/learningStore";
import { type StoreServices, useStoreServices } from "./useStoreServices";

type Cards = {
	library: CardLibrary;
	/** Answers to cards, for Results; null in the browser demo. */
	reviews: CardReviewLog | null;
};

/**
 * What the Cards page gets: still `loading`, `unavailable` with the problem, or `ready` with the
 * card `library` and the review log (`reviews`, null in the browser demo).
 */
export type CardServices = StoreServices<Cards>;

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

/** The browser demo's card services: a library kept in memory and no review log. */
const inMemory = (): Cards => ({ library: memoryCardLibraryForTests(), reviews: null });
/** The card services backed by the local database. */
const fromStore = (store: LearningStore): Cards => ({
	library: store.cards,
	reviews: store.cardReviews,
});

/**
 * The learner's cards: in the local database in the desktop and Android apps, in memory in the
 * browser (see `useStoreServices`).
 */
export function useCardServices(): CardServices {
	return useStoreServices(fromStore, inMemory);
}
