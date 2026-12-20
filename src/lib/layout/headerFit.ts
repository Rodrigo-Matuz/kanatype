/**
 * Width the full one-row header needs. In full mode every header item keeps its natural width
 * and never wraps (App.css), so the header fits exactly when the window is at least this wide.
 * The reference page centres its title on the whole header, so each side must leave room for
 * the wider of the two side groups.
 */
export function requiredHeaderWidth({
	padding,
	gap,
	items,
	centered,
}: {
	padding: number;
	gap: number;
	items: number[];
	centered: boolean;
}): number {
	if (centered && items.length === 3) {
		return padding + items[1] + 2 * Math.max(items[0], items[2]) + 2 * gap;
	}
	return (
		padding + items.reduce((sum, width) => sum + width, 0) + gap * Math.max(0, items.length - 1)
	);
}

/** Measures a rendered full-mode header (see requiredHeaderWidth). */
export function measureHeader(header: HTMLElement, centered: boolean): number {
	// Through the element's own window: tests run without browser globals.
	const style = header.ownerDocument.defaultView?.getComputedStyle(header);
	if (!style) return 0;
	const items = [...header.children]
		.map((child) => child.getBoundingClientRect().width)
		.filter((width) => width > 0);
	return requiredHeaderWidth({
		padding: Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight),
		gap: Number.parseFloat(style.columnGap) || 0,
		items,
		centered,
	});
}
