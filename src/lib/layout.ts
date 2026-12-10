/**
 * From this CSS width the practice page uses two columns (prompt left, answering right). The
 * width is measured after zoom, so zooming in on a window can bring the single column back.
 * App.css repeats the number in its wide-layout media query; layout.test.ts keeps them equal.
 */
export const WIDE_LAYOUT_MIN_WIDTH = 1100;
export const WIDE_LAYOUT_QUERY = `(min-width: ${WIDE_LAYOUT_MIN_WIDTH}px)`;
