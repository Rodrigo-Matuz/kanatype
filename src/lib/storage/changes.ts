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
