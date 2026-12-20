/**
 * Takes the reader to an element and says when they have arrived. The page may scroll smoothly,
 * and `scrollend` is not in every WebView, so arrival is judged by the element holding still for
 * a few frames, which works everywhere. A timeout stops it waiting for something that never
 * settles.
 */

const STILL_FRAMES = 6;
const MAX_WAIT_MS = 1500;
const MOVED_PX = 0.5;

type Frames = (callback: () => void) => void;

/**
 * Runs a callback on the next animation frame of the element's window, or after 16 ms when there
 * is no `requestAnimationFrame`.
 */
function framesOf(el: Element): Frames {
	const view = el.ownerDocument.defaultView;
	return (callback) => {
		if (view?.requestAnimationFrame) view.requestAnimationFrame(() => callback());
		else setTimeout(callback, 16);
	};
}

/** Whether the person asked their system for less motion. */
export function prefersReducedMotion(): boolean {
	return globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches === true;
}

/** Scrolls `el` to the middle of its scroll area and resolves once it has stopped moving. */
export async function landOn(el: HTMLElement, smooth = !prefersReducedMotion()): Promise<void> {
	el.scrollIntoView?.({ behavior: smooth ? "smooth" : "auto", block: "center" });
	if (!smooth) return;
	const frame = framesOf(el);
	const started = Date.now();
	let last = el.getBoundingClientRect().top;
	let still = 0;
	while (still < STILL_FRAMES && Date.now() - started < MAX_WAIT_MS) {
		await new Promise<void>((resolve) => frame(resolve));
		const top = el.getBoundingClientRect().top;
		still = Math.abs(top - last) < MOVED_PX ? still + 1 : 0;
		last = top;
	}
}

/** Looks for an element that may not be rendered yet, frame by frame, for up to `ms`. */
export async function waitFor<T extends Element>(
	find: () => T | null,
	doc: Document = document,
	ms = 1000,
): Promise<T | null> {
	const view = doc.defaultView;
	const started = Date.now();
	for (;;) {
		const found = find();
		if (found || Date.now() - started >= ms) return found;
		await new Promise<void>((resolve) => {
			if (view?.requestAnimationFrame) view.requestAnimationFrame(() => resolve());
			else setTimeout(resolve, 16);
		});
	}
}
