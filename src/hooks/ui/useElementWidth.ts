import { useLayoutEffect, useRef, useState } from "react";

/**
 * The width of an element, kept current as it resizes, so a chart can be drawn at the size it
 * is shown. `fallback` is used until the element has a width (and where nothing is laid out).
 */
export function useElementWidth<T extends HTMLElement>(fallback = 600) {
	const ref = useRef<T>(null);
	const [width, setWidth] = useState(fallback);
	useLayoutEffect(() => {
		const element = ref.current;
		if (!element) return;
		const read = () => {
			const next = Math.round(element.clientWidth);
			if (next > 0) setWidth(next);
		};
		read();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(read);
		observer.observe(element);
		return () => observer.disconnect();
	}, []);
	return [ref, width] as const;
}
