import { isTauri } from "@tauri-apps/api/core";
import { X } from "lucide-react";
import {
	createContext,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useState,
	useSyncExternalStore,
} from "react";
import { useNavigate } from "react-router-dom";
import { Leaving, Presence } from "@/components/motion/Reveal";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { autoUpdateCheck, usePreference } from "@/lib/core/preferences";
import { isAndroidApp, isMobileDevice } from "@/lib/platform/platform";
import {
	createUpdater,
	type InstallKind,
	markAnnounced,
	runBeforeUpdate,
	shouldAnnounce,
	type UpdateAdapter,
	type Updater,
	type UpdateState,
} from "@/lib/update/updater";
import { UPDATE_FOCUS } from "./landOnUpdate";

const PREVIEW_KEY = "kanatype-update-preview";
const STARTUP_DELAY = 4000;
const NOTICE_DURATION = 10_000;

/**
 * Development preview of the update UI in a browser: set localStorage
 * `kanatype-update-preview` to an install kind (nsis, nix, deb, msi…) and reload. The notes are
 * the repository's RELEASE.md. Stripped from production builds.
 */
function previewAdapter(kind: InstallKind): UpdateAdapter {
	return {
		installKind: async () => kind,
		check: async () => ({
			version: "9.9.9",
			currentVersion: "1.3.0",
			notes: (await import("../../../RELEASE.md?raw")).default,
		}),
		install: async (onProgress) => {
			for (let step = 1; step <= 10; step++) {
				await new Promise((resolve) => setTimeout(resolve, 150));
				onProgress(step / 10);
			}
		},
	};
}

/**
 * The update adapter for this build, or null when it cannot update. Development builds get only
 * the preview adapter, and only when its localStorage key is set; browsers get none; the Android
 * app uses its own adapter and other desktops the native one.
 */
async function defaultAdapter(): Promise<UpdateAdapter | null> {
	if (import.meta.env.DEV) {
		const kind = globalThis.localStorage?.getItem(PREVIEW_KEY);
		return kind ? previewAdapter(kind as InstallKind) : null;
	}
	if (!isTauri()) return null;
	if (isMobileDevice()) {
		const { androidUpdateAdapter } = await import("@/lib/update/android");
		return isAndroidApp() ? androidUpdateAdapter() : null;
	}
	const { nativeUpdateAdapter } = await import("@/lib/update/native");
	return nativeUpdateAdapter();
}

const UpdateContext = createContext<Updater | null>(null);

/**
 * Checks for a new release once, a few seconds after start-up (unless the user turned that off
 * in Settings), and announces it once per version with a notice that leads to the settings page.
 * Browsers and development builds never check (except the opt-in preview above).
 */
export function UpdateProvider({
	children,
	adapter,
	startupDelay = STARTUP_DELAY,
}: {
	children: ReactNode;
	/** Injected in tests; by default the native adapter (or the dev preview). */
	adapter?: UpdateAdapter | null;
	startupDelay?: number;
}) {
	const [updater, setUpdater] = useState<Updater | null>(() =>
		adapter ? createUpdater(adapter, runBeforeUpdate) : null,
	);
	const [notice, setNotice] = useState<string | null>(null);
	const [autoCheck] = usePreference(autoUpdateCheck);

	useEffect(() => {
		if (adapter !== undefined) return;
		let cancelled = false;
		void defaultAdapter().then((found) => {
			if (!cancelled && found) setUpdater(createUpdater(found, runBeforeUpdate));
		});
		return () => {
			cancelled = true;
		};
	}, [adapter]);

	useEffect(() => {
		if (!updater || !autoCheck) return;
		const timer = setTimeout(async () => {
			const state = await updater.check();
			if (state.status !== "available") return;
			const { version } = state.candidate;
			if (!shouldAnnounce(version, globalThis.localStorage)) return;
			markAnnounced(version, globalThis.localStorage);
			setNotice(version);
		}, startupDelay);
		return () => clearTimeout(timer);
	}, [updater, autoCheck, startupDelay]);

	useEffect(() => {
		if (!notice) return;
		const timer = setTimeout(() => setNotice(null), NOTICE_DURATION);
		return () => clearTimeout(timer);
	}, [notice]);

	return (
		<UpdateContext.Provider value={updater}>
			{children}
			<Presence>
				{notice && (
					<UpdateNotice key="notice" version={notice} onClose={() => setNotice(null)} />
				)}
			</Presence>
		</UpdateContext.Provider>
	);
}

/**
 * The notice that a new version exists, with a button that opens Settings at the update section
 * and a dismiss button. It is announced politely to screen readers.
 */
function UpdateNotice({ version, onClose }: { version: string; onClose: () => void }) {
	const { t } = useLanguage();
	const navigate = useNavigate();
	return (
		<Leaving as="aside" className="update-notice" aria-live="polite">
			<span>{t("update.notice", { version })}</span>
			<Button
				type="button"
				size="sm"
				onClick={() => {
					onClose();
					navigate("/settings", { state: { focus: UPDATE_FOCUS } });
				}}
			>
				{t("update.noticeAction")}
			</Button>
			<Button
				type="button"
				variant="ghost"
				size="icon-sm"
				aria-label={t("update.dismiss")}
				onClick={onClose}
			>
				<X aria-hidden="true" size={16} />
			</Button>
		</Leaving>
	);
}

const idle: UpdateState = { status: "idle" };
/** A subscribe function that never notifies, used when there is no updater. */
const noop = () => () => {};

/** The updater (null when this build can't check) and its current state. */
export function useUpdate(): { updater: Updater | null; state: UpdateState } {
	const updater = useContext(UpdateContext);
	const subscribe = useMemo(() => updater?.subscribe ?? noop, [updater]);
	const snapshot = () => updater?.state() ?? idle;
	const state = useSyncExternalStore(subscribe, snapshot, snapshot);
	return { updater, state };
}
