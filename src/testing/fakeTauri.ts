/**
 * A stand-in for the Tauri runtime, for tests of code that calls `invoke`, `listen` and the window.
 * `@tauri-apps/api` talks to `window.__TAURI_INTERNALS__`, so a test that provides one (and sets
 * `isTauri`) exercises the real API wrappers without mocking any module. Call `restore()` when done.
 */
export type TauriCall = { cmd: string; args: unknown };
type Handler = (args: unknown) => unknown;

/** What the globals were before the first fake went in, so a second install cannot hide it. */
let original: { window: unknown; isTauri: unknown } | null = null;

/**
 * Puts a fake runtime on `globalThis` (or on `host`, a window the test already has). `restore()` puts
 * the globals back to what they were before the FIRST install, even if a test installed twice.
 */
export function installFakeTauri(handlers: Record<string, Handler> = {}, host: object = {}) {
	const scope = globalThis as unknown as Record<string, unknown>;
	original ??= { window: scope.window, isTauri: scope.isTauri };
	const saved = original;
	const calls: TauriCall[] = [];
	const callbacks = new Map<number, (payload: unknown) => unknown>();
	let nextId = 1;
	const label = { label: "main", windowLabel: "main" };
	// `host` lets a test that already has a DOM (happy-dom) put the runtime on its own window.
	scope.window = Object.assign(host, {
		__TAURI_INTERNALS__: {
			metadata: { currentWindow: label, currentWebview: label },
			transformCallback(callback: (payload: unknown) => unknown) {
				const id = nextId++;
				callbacks.set(id, callback);
				return id;
			},
			unregisterCallback: (id: number) => callbacks.delete(id),
			convertFileSrc: (path: string) => path,
			async invoke(cmd: string, args: unknown) {
				calls.push({ cmd, args });
				const handler = handlers[cmd];
				return handler ? handler(args) : undefined;
			},
		},
		__TAURI_EVENT_PLUGIN_INTERNALS__: { unregisterListener: () => undefined },
	});
	scope.isTauri = true;
	return {
		calls,
		/** The commands invoked so far, in order. */
		commands: () => calls.map((call) => call.cmd),
		/** Delivers `payload` to a registered callback (an event handler or a channel). */
		emit: (id: number, payload: unknown) => callbacks.get(id)?.(payload),
		restore() {
			scope.window = saved.window;
			scope.isTauri = saved.isTauri;
			if (saved.window === undefined) delete scope.window;
			if (saved.isTauri === undefined) delete scope.isTauri;
			original = null;
		},
	};
}
