/**
 * From this CSS width the practice page uses two columns (prompt left, answering right). The
 * width is measured after zoom, so zooming in on a window can bring the single column back.
 * App.css repeats the number in its wide-layout media query; layout.test.ts keeps them equal.
 */
export const WIDE_LAYOUT_MIN_WIDTH = 1100;
/** The media query for `WIDE_LAYOUT_MIN_WIDTH` and wider; one half of `TWO_COLUMN_QUERY`. */
export const WIDE_LAYOUT_QUERY = `(min-width: ${WIDE_LAYOUT_MIN_WIDTH}px)`;

/**
 * A phone held sideways: wide, but short. It is told apart by its height, not its width, because
 * 844 px of width is a phone here and a small window anywhere else. Under this query the header
 * is slim, the practice page uses its two columns, and the pages use the height they have.
 * App.css repeats the query in its landscape blocks; layout.test.ts keeps them equal.
 */
export const LANDSCAPE_MAX_HEIGHT = 500;
/**
 * The media query for a phone held sideways: landscape and at most `LANDSCAPE_MAX_HEIGHT` px tall.
 */
export const LANDSCAPE_QUERY = `(orientation: landscape) and (max-height: ${LANDSCAPE_MAX_HEIGHT}px)`;
/** The practice page's two columns: a wide window, or a phone held sideways. */
export const TWO_COLUMN_QUERY = `${WIDE_LAYOUT_QUERY}, ${LANDSCAPE_QUERY}`;
