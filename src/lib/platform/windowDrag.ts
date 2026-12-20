/**
 * Makes a whole area (the header) drag the native window, buttons included: pressing and moving
 * the mouse past a few pixels starts a window drag, while a press and release without moving is
 * an ordinary click. Double-clicking an empty spot maximizes or restores, like a title bar.
 * Mouse events only, so touch screens keep plain taps.
 */
export type DraggableWindow = {
	startDragging(): Promise<void>;
	toggleMaximize(): Promise<void>;
};

const THRESHOLD = 4;
const INTERACTIVE = "button, a, input, select, textarea, label, [role='button'], [role='menu']";

/**
 * Adds the drag and double-click listeners to `area`. `window` is the native window to move, not
 * the DOM window. Returns a function that removes the listeners.
 */
export function attachWindowDrag(area: HTMLElement, window: DraggableWindow): () => void {
	const view = area.ownerDocument.defaultView;
	let start: { x: number; y: number } | null = null;
	let swallowClick = false;

	const onMouseDown = (event: MouseEvent) => {
		swallowClick = false;
		if (event.button !== 0) return;
		const target = event.target as Element | null;
		const interactive = typeof target?.closest === "function" && target.closest(INTERACTIVE);
		if (!interactive && event.detail === 2) {
			start = null;
			void window.toggleMaximize();
			return;
		}
		start = { x: event.clientX, y: event.clientY };
	};
	const onMouseMove = (event: MouseEvent) => {
		if (!start) return;
		if ((event.buttons & 1) === 0) {
			start = null;
			return;
		}
		if (Math.hypot(event.clientX - start.x, event.clientY - start.y) < THRESHOLD) return;
		start = null;
		// The press became a drag: the button under it must not also act on release.
		swallowClick = true;
		void window.startDragging();
	};
	const onMouseUp = () => {
		start = null;
	};
	const onClick = (event: MouseEvent) => {
		if (!swallowClick) return;
		swallowClick = false;
		event.preventDefault();
		event.stopPropagation();
	};

	area.addEventListener("mousedown", onMouseDown);
	area.addEventListener("click", onClick, true);
	view?.addEventListener("mousemove", onMouseMove);
	view?.addEventListener("mouseup", onMouseUp);
	return () => {
		area.removeEventListener("mousedown", onMouseDown);
		area.removeEventListener("click", onClick, true);
		view?.removeEventListener("mousemove", onMouseMove);
		view?.removeEventListener("mouseup", onMouseUp);
	};
}
