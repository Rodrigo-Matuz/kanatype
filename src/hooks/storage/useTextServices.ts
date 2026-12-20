import type { ChallengeLog } from "@/lib/storage/challengeLog";
import type { LearningStore } from "@/lib/storage/learningStore";
import { createMemoryLibrary, type TextLibrary } from "@/lib/textTyping/library";
import { type StoreServices, useStoreServices } from "./useStoreServices";

type Texts = {
	library: TextLibrary;
	/** Where typing runs are written (only while history is on); null in the browser. */
	challenges: ChallengeLog | null;
};

/**
 * What the Text page gets: still `loading`, `unavailable` with the problem, or `ready` with the
 * text `library` and the typing-run log (`challenges`, null in the browser demo).
 */
export type TextServices = StoreServices<Texts>;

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

/** The browser demo's text services: a library kept in memory and no challenge log. */
const inMemory = (): Texts => ({ library: memoryTextLibraryForTests(), challenges: null });
/** The text services backed by the local database. */
const fromStore = (store: LearningStore): Texts => ({
	library: store.texts,
	challenges: store.challenges,
});

/**
 * The text library and the typing-run log: in the local database in the desktop and Android apps,
 * in memory in the browser (see `useStoreServices`).
 */
export function useTextServices(): TextServices {
	return useStoreServices(fromStore, inMemory);
}
