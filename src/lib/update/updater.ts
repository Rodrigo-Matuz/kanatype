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
	| "unknown";

/** What the update card offers. Only "install" replaces files, and only files we own. */
export type UpdateAction = "install" | "nix" | "package" | "reinstall" | "manual";

export function actionFor(kind: InstallKind): UpdateAction {
	switch (kind) {
		case "nsis":
		case "appimage":
			return "install";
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
		case "unknown":
			return null;
		default:
			return "linux-x86_64-appimage";
	}
}

export const RELEASES_URL = "https://github.com/Rodrigo-Matuz/kanatype/releases";
export const NIX_UPDATE_COMMAND = "nix flake update kanatype";
export const releaseUrl = (version: string) => `${RELEASES_URL}/tag/v${version}`;

export type Candidate = { version: string; currentVersion: string; notes: string };

export interface UpdateAdapter {
	installKind(): Promise<InstallKind>;
	/** Newer release metadata for this target, or null when up to date. */
	check(target: string): Promise<Candidate | null>;
	/** Downloads, verifies and installs the checked update; `fraction` is null when unknown. */
	install(onProgress: (fraction: number | null) => void): Promise<void>;
}

export type UpdateState =
	| { status: "idle" | "checking" | "current" | "unsupported" }
	| { status: "available"; candidate: Candidate; action: UpdateAction }
	| { status: "downloading"; candidate: Candidate; action: UpdateAction; progress: number | null }
	| { status: "installing"; candidate: Candidate; action: UpdateAction }
	| { status: "failed"; candidate: Candidate; action: UpdateAction };

export type Updater = {
	state(): UpdateState;
	subscribe(listener: () => void): () => void;
	/** One check; concurrent calls share it. Errors (offline, bad feed) end as "current". */
	check(): Promise<UpdateState>;
	/** Only for the "install" action, after an explicit click. Never retried on its own. */
	install(): Promise<void>;
};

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
					? { status: "available", candidate, action: actionFor(kind) }
					: { status: "current" },
			);
		} catch {
			set({ status: "current" });
		}
		return state;
	}

	return {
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
			const { candidate, action } = state;
			set({ status: "downloading", candidate, action, progress: null });
			try {
				await beforeInstall();
				await adapter.install((progress) => {
					if (state.status === "downloading") {
						set({
							status: "downloading",
							candidate,
							action,
							progress: progress === null ? null : Math.min(1, Math.max(0, progress)),
						});
					}
				});
				// Windows exits as the installer starts; Linux relaunches. Reaching here means
				// the handoff happened.
				set({ status: "installing", candidate, action });
			} catch {
				set({ status: "failed", candidate, action });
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

export function markAnnounced(version: string, storage: Pick<Storage, "setItem"> | undefined) {
	try {
		storage?.setItem(SEEN_KEY, version);
	} catch {
		// Storage can be unavailable (private mode); the toast may then repeat.
	}
}

/** Work that must finish before an installer may close the app (e.g. saving progress). */
const beforeUpdate = new Set<() => void>();
export function onBeforeUpdate(task: () => void) {
	beforeUpdate.add(task);
	return () => {
		beforeUpdate.delete(task);
	};
}
export function runBeforeUpdate() {
	for (const task of beforeUpdate) task();
}
