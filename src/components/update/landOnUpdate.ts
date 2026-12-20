import { useEffect } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { landOn, waitFor } from "@/lib/layout/landOn";

/** The route state the update notice sends with its button: "take me to the update". */
export const UPDATE_FOCUS = "update";

/** How long the arrival cue stays on the update row. */
const CUE_MS = 2200;

/**
 * Settings: when the update notice sent the reader here, scroll to the update row, put the focus on
 * it (without a second scroll) and mark it with a cue once the page has stopped moving. The row
 * appears a moment after the page does, so it is looked for for a second; if it never shows, the
 * reader lands on the About group where it would have been. The route state is cleared at the end
 * so a reload or Back does not scroll again.
 */
export function useLandOnUpdate(fallbackId: string) {
	const location = useLocation();
	const navigate = useNavigate();
	const wanted = (location.state as { focus?: string } | null)?.focus === UPDATE_FOCUS;
	const key = location.key;
	const path = location.pathname;
	// biome-ignore lint/correctness/useExhaustiveDependencies: `key` restarts it for each visit
	useEffect(() => {
		if (!wanted) return;
		let cancelled = false;
		void (async () => {
			const row = await waitFor(() => document.querySelector<HTMLElement>(".update-banner"));
			if (cancelled) return;
			const target = row ?? document.getElementById(fallbackId);
			if (target) await landOn(target);
			if (cancelled) return;
			if (row) {
				row.focus({ preventScroll: true });
				row.setAttribute("data-landed", "");
				// Not cleared with the effect: clearing the route state below re-runs it, and the cue
				// still has to be taken off the row afterwards.
				setTimeout(() => row.removeAttribute("data-landed"), CUE_MS);
			}
			navigate(path, { replace: true, state: null });
		})();
		return () => {
			cancelled = true;
		};
	}, [wanted, key, path, navigate, fallbackId]);
}
