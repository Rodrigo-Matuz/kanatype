/**
 * Told when the learning data was deleted, so a page that is showing it (Results) can empty
 * itself at once instead of waiting for the next visit.
 */
const listeners = new Set<() => void>();

/** Calls `listener` on every `notifyLearningDataChanged`. Returns the function that removes it. */
export function onLearningDataChanged(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

/**
 * Calls every listener, on a copy of the list so one may unsubscribe while it runs. Called after
 * the history is deleted, restored or started anew.
 */
export function notifyLearningDataChanged() {
	for (const listener of [...listeners]) listener();
}

/**
 * Told when something other than the page itself added, edited or deleted cards or texts (an AI
 * assistant, through the MCP), so an open Cards or Text page, and the card count on the start
 * page, reload their lists at once instead of showing the old ones until the app is reopened.
 */
const libraryListeners = new Set<() => void>();

/** Calls `listener` on every `notifyLibraryChanged`. Returns the function that removes it. */
export function onLibraryChanged(listener: () => void): () => void {
	libraryListeners.add(listener);
	return () => {
		libraryListeners.delete(listener);
	};
}

/**
 * Calls every listener, on a copy of the list so one may unsubscribe while it runs. Called when
 * the MCP bridge changes cards or texts, and after a restore.
 */
export function notifyLibraryChanged() {
	for (const listener of [...libraryListeners]) listener();
}
