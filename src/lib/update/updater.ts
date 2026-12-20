/**
 * In-app update policy and state, shared by every platform. Native work goes through an
 * injected adapter (see native.ts), so this module runs and is tested without Tauri.
 * Design and decisions: docs/IN_APP_UPDATER_PLAN.md.
 */

/** How this copy was installed, as reported by the native `install_kind` command. */
export type InstallKind =
	| "nsis"
	| "msi"
	| "appimage"
	| "appimage-readonly"
	| "deb"
	| "rpm"
	| "nix"
	| "android-apk"
	| "android-store"
	| "unknown";

/** What the update card offers. Only "install" replaces files, and only files we own. */
export type UpdateAction = "install" | "nix" | "package" | "store" | "reinstall" | "manual";

/**
 * What the update card offers for an install kind; `manual` for kinds with no case of their own
 * (`appimage-readonly`, `unknown`).
 */
export function actionFor(kind: InstallKind): UpdateAction {
	switch (kind) {
		case "nsis":
		case "appimage":
		case "android-apk":
			return "install";
		case "android-store":
			return "store";
		case "nix":
			return "nix";
		case "deb":
		case "rpm":
			return "package";
		case "msi":
			return "reinstall";
		default:
			return "manual";
	}
}

/**
 * The feed entry to read. Package-managed Linux installs read the AppImage entry for the
 * version and notes only: they never download it.
 */
export function checkTarget(kind: InstallKind): string | null {
	switch (kind) {
		case "nsis":
		case "msi":
			return "windows-x86_64-nsis";
		case "android-apk":
		case "android-store":
			return "android-arm64";
		case "unknown":
			return null;
		default:
			return "linux-x86_64-appimage";
	}
}

/** The project's GitHub releases page; `releaseUrl` builds on it. */
export const RELEASES_URL = "https://github.com/Rodrigo-Matuz/kanatype/releases";
/** The command the update dialog shows to people who installed with Nix. */
export const NIX_UPDATE_COMMAND = "nix flake update kanatype";
/** The GitHub release page of a version, given without the leading `v`. */
export const releaseUrl = (version: string) => `${RELEASES_URL}/tag/v${version}`;

/**
 * A newer release found by `UpdateAdapter.check`: its version, the version now running and its
 * release notes as Markdown text.
 */
export type Candidate = { version: string; currentVersion: string; notes: string };

/**
 * The native part of updating, which `createUpdater` works through. `androidUpdateAdapter` is one;
 * tests supply their own.
 */
export interface UpdateAdapter {
	installKind(): Promise<InstallKind>;
	/** Newer release metadata for this target, or null when up to date. */
	check(target: string): Promise<Candidate | null>;
	/** Downloads, verifies and installs the checked update; `fraction` is null when unknown. */
	install(onProgress: (fraction: number | null) => void): Promise<void>;
	/** Android: installing needs the user's "Install unknown apps" permission first. */
	installPermission?: { granted(): Promise<boolean>; request(): Promise<void> };
}

type Found = { candidate: Candidate; action: UpdateAction; kind: InstallKind };
/**
 * Where an update check or install stands, as `Updater.state` reports it. Statuses that carry a
 * release also carry the action to offer and the install kind. "unreachable" means the check failed
 * and "unsupported" means this install kind has no feed to check.
 */
export type UpdateState =
	| { status: "idle" | "checking" | "current" | "unreachable" | "unsupported" }
	| ({ status: "available" | "installing" | "failed" } & Found)
	| ({ status: "downloading"; progress: number | null } & Found);

/**
 * The update state machine `createUpdater` returns. `subscribe` returns a function that stops the
 * listener.
 */
export type Updater = {
	state(): UpdateState;
	subscribe(listener: () => void): () => void;
	/** One check; concurrent calls share it. A check that fails (offline, bad feed) ends as "unreachable", so nothing claims the app is up to date. */
	check(): Promise<UpdateState>;
	/** Only for the "install" action, after an explicit click. Never retried on its own. */
	install(): Promise<void>;
	/** Present when installing needs a user permission first (Android). */
	permission: UpdateAdapter["installPermission"] | null;
};

/**
 * An updater over `adapter` that notifies subscribers on every state change. `beforeInstall` runs
 * before the download starts. It does not throw: a failed check ends as `unreachable` and a failed
 * install as `failed`.
 */
export function createUpdater(
	adapter: UpdateAdapter,
	beforeInstall: () => void | Promise<void> = () => {},
): Updater {
	let state: UpdateState = { status: "idle" };
	let pending: Promise<UpdateState> | null = null;
	const listeners = new Set<() => void>();
	const set = (next: UpdateState) => {
		state = next;
		for (const listener of listeners) listener();
	};

	async function runCheck(): Promise<UpdateState> {
		set({ status: "checking" });
		try {
			const kind = await adapter.installKind();
			const target = checkTarget(kind);
			if (!target) {
				set({ status: "unsupported" });
				return state;
			}
			const candidate = await adapter.check(target);
			set(
				candidate
					? { status: "available", candidate, action: actionFor(kind), kind }
					: { status: "current" },
			);
		} catch {
			set({ status: "unreachable" });
		}
		return state;
	}

	return {
		permission: adapter.installPermission ?? null,
		state: () => state,
		subscribe(listener) {
			listeners.add(listener);
			return () => listeners.delete(listener);
		},
		check() {
			if (state.status === "downloading" || state.status === "installing") {
				return Promise.resolve(state);
			}
			pending ??= runCheck().finally(() => {
				pending = null;
			});
			return pending;
		},
		async install() {
			if (
				(state.status !== "available" && state.status !== "failed") ||
				state.action !== "install"
			) {
				return;
			}
			const { candidate, action, kind } = state;
			set({ status: "downloading", candidate, action, kind, progress: null });
			try {
				await beforeInstall();
				await adapter.install((progress) => {
					if (state.status === "downloading") {
						set({
							status: "downloading",
							candidate,
							action,
							kind,
							progress: progress === null ? null : Math.min(1, Math.max(0, progress)),
						});
					}
				});
				// Windows exits as the installer starts; Linux relaunches. Reaching here means
				// the handoff happened.
				set({ status: "installing", candidate, action, kind });
			} catch {
				set({ status: "failed", candidate, action, kind });
			}
		},
	};
}

const SEEN_KEY = "kanatype-update-seen";

/** The startup toast is shown once per version. */
export function shouldAnnounce(version: string, storage: Pick<Storage, "getItem"> | undefined) {
	try {
		return storage?.getItem(SEEN_KEY) !== version;
	} catch {
		return true;
	}
}

/** Remembers that the toast for `version` was shown; storage errors are ignored. */
export function markAnnounced(version: string, storage: Pick<Storage, "setItem"> | undefined) {
	try {
		storage?.setItem(SEEN_KEY, version);
	} catch {
		// Storage can be unavailable (private mode); the toast may then repeat.
	}
}

/** Work that must finish before an installer may close the app (e.g. saving progress). */
const beforeUpdate = new Set<() => void>();
/** Registers a task for `runBeforeUpdate`. Returns a function that removes it. */
export function onBeforeUpdate(task: () => void) {
	beforeUpdate.add(task);
	return () => {
		beforeUpdate.delete(task);
	};
}
/** Runs the registered tasks in the order they were added; a task that throws stops the rest. */
export function runBeforeUpdate() {
	for (const task of beforeUpdate) task();
}
