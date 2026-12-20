/**
 * Work that must finish before the window closes, such as writing the answers still buffered
 * for the history. Closing waits for these, but never for long: a database that hangs must not
 * keep the window from closing.
 */
const tasks = new Set<() => Promise<void> | void>();

/**
 * The longest, in milliseconds, `runBeforeClose` waits for the registered tasks unless given
 * another limit.
 */
export const CLOSE_WAIT_MS = 2000;

/** Registers work to finish before the window closes. Returns a function that unregisters it. */
export function onBeforeClose(task: () => Promise<void> | void): () => void {
	tasks.add(task);
	return () => {
		tasks.delete(task);
	};
}

/** Runs every registered task and resolves when all are done, or after `limitMs`, whichever is first. */
export async function runBeforeClose(limitMs: number = CLOSE_WAIT_MS): Promise<void> {
	if (tasks.size === 0) return;
	const running = Promise.all(
		[...tasks].map(async (task) => {
			try {
				await task();
			} catch {
				// One task failing must not stop the others, or the window from closing.
			}
		}),
	);
	let timer: ReturnType<typeof setTimeout> | undefined;
	const limit = new Promise<void>((resolve) => {
		timer = setTimeout(resolve, limitMs);
	});
	await Promise.race([running, limit]);
	clearTimeout(timer);
}

/**
 * Writes what is buffered now (the answers of the last few seconds), for a page that is about to
 * read the history. Waits at most `limitMs`.
 */
export const flushPendingWrites = (limitMs = 1500): Promise<void> => runBeforeClose(limitMs);
