import { useEffect } from "react";
import { Toast, useToast } from "@/components/ui/toast";
import { currentBase, useZoomFactors, useZoomRequest } from "@/hooks/ui/useZoom";
import { useShortcut } from "@/lib/core/shortcuts";
import { appliedZoom, fitLevel, levelAfterKey, scaleFor, zoomKey } from "@/lib/layout/zoom";
import { capabilities } from "@/lib/platform/platform";

let normalized = false;

/**
 * Applies the chosen zoom to the desktop webview (the layouts then react as to a smaller or
 * larger window) and handles Ctrl and + / - / 0. Renders nothing except its own messages.
 * The applied level can be lower than the chosen one while the window is too small for it.
 */
export default function ZoomController() {
	const enabled = capabilities().zoom;
	const { toast, show } = useToast(2600);
	const { level, request } = useZoomRequest(show);
	const factors = useZoomFactors();

	useEffect(() => {
		if (!enabled) return;
		let cancelled = false;
		const apply = async () => {
			if (!normalized) {
				// A page reload keeps the webview's zoom while this page forgets it: start from 100%.
				normalized = true;
				try {
					const { getCurrentWebview } = await import("@tauri-apps/api/webview");
					await getCurrentWebview().setZoom(1);
				} catch {
					/* Not in the desktop app, or the permission is missing: nothing to normalise. */
				}
				appliedZoom.scale = 1;
			}
			const effective = fitLevel(level, currentBase(), factors);
			const scale = scaleFor(effective, factors);
			if (scale === appliedZoom.scale) return;
			const previous = appliedZoom.scale;
			// Set first: the resize event the zoom causes must be measured at the new scale.
			appliedZoom.scale = scale;
			try {
				const { getCurrentWebview } = await import("@tauri-apps/api/webview");
				if (!cancelled) await getCurrentWebview().setZoom(scale);
			} catch {
				appliedZoom.scale = previous;
			}
		};
		void apply();
		const onResize = () => void apply();
		window.addEventListener("resize", onResize);
		return () => {
			cancelled = true;
			window.removeEventListener("resize", onResize);
		};
	}, [enabled, level, factors]);

	useShortcut(
		(event) => {
			const key = zoomKey(event);
			if (!key) return;
			event.preventDefault();
			request(levelAfterKey(level, key));
			return true;
		},
		{ layer: "global", whileModal: true },
		enabled,
	);

	return enabled ? <Toast toast={toast} /> : null;
}
