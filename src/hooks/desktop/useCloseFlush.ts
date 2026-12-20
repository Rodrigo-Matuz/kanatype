import { useEffect } from "react";
import { runBeforeClose } from "@/lib/platform/closeFlush";
import { capabilities } from "@/lib/platform/platform";

/**
 * Desktop app: lets work registered with `onBeforeClose` finish before the window goes away,
 * however it was closed (the header button, Alt+F4, the window manager). The handler runs while
 * the close is held; when it returns, the window is destroyed.
 */
export function useCloseFlush() {
	useEffect(() => {
		if (!capabilities().desktopApp) return;
		let stop: (() => void) | null = null;
		let cancelled = false;
		void import("@tauri-apps/api/window")
			.then(({ getCurrentWindow }) =>
				getCurrentWindow().onCloseRequested(async () => {
					await runBeforeClose();
				}),
			)
			.then((unlisten) => {
				if (cancelled) unlisten();
				else stop = unlisten;
			})
			.catch(() => {
				// Without the listener the window simply closes as before.
			});
		return () => {
			cancelled = true;
			stop?.();
		};
	}, []);
}
