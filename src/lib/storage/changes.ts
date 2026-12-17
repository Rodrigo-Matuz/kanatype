/**
 * Told when the learning data was deleted, so a page that is showing it (Results) can empty
 * itself at once instead of waiting for the next visit.
 */
const listeners = new Set<() => void>();

export function onLearningDataChanged(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function notifyLearningDataChanged() {
	for (const listener of [...listeners]) listener();
}

/**
 * Told when something other than the page itself added, edited or deleted cards or texts (an AI
 * assistant, through the MCP), so an open Cards or Text page, and the card count on the start
 * page, reload their lists at once instead of showing the old ones until the app is reopened.
 */
const libraryListeners = new Set<() => void>();

export function onLibraryChanged(listener: () => void): () => void {
	libraryListeners.add(listener);
	return () => {
		libraryListeners.delete(listener);
	};
}

export function notifyLibraryChanged() {
	for (const listener of [...libraryListeners]) listener();
}
