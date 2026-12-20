/**
 * Splits a text into the characters a person sees (graphemes), in order; joining the result gives
 * the text back.
 */
export type Segment = (text: string) => string[];

/** The part of `Intl.Segmenter` used here (the project's TypeScript lib predates it). */
type GraphemeSegmenter = { segment(text: string): Iterable<{ segment: string }> };
type SegmenterConstructor = new (
	locales?: string | string[],
	options?: { granularity: "grapheme" },
) => GraphemeSegmenter;

let segmenter: GraphemeSegmenter | null | undefined;

/**
 * The grapheme `Intl.Segmenter`, created on first use and kept; null when the runtime has none or
 * cannot make one.
 */
function intlSegmenter(): GraphemeSegmenter | null {
	if (segmenter === undefined) {
		try {
			const Segmenter = (Intl as unknown as { Segmenter?: SegmenterConstructor }).Segmenter;
			segmenter =
				typeof Segmenter === "function"
					? new Segmenter(undefined, { granularity: "grapheme" })
					: null;
		} catch {
			segmenter = null;
		}
	}
	return segmenter;
}

/**
 * Code points, with combining marks, variation selectors, emoji modifiers and joined sequences
 * attached to the character before them, and regional indicators paired into flags. Used where
 * `Intl.Segmenter` is missing (older WebKitGTK); close to, not identical to, the real thing.
 */
export function segmentFallback(text: string): string[] {
	const out: string[] = [];
	let joinNext = false;
	let flagHalf = false;
	for (const char of text) {
		const code = char.codePointAt(0) ?? 0;
		const attaches =
			/\p{M}/u.test(char) ||
			(code >= 0xfe00 && code <= 0xfe0f) ||
			(code >= 0x1f3fb && code <= 0x1f3ff) ||
			code === 0x200d;
		const regional = code >= 0x1f1e6 && code <= 0x1f1ff;
		if (out.length > 0 && (attaches || joinNext || (regional && flagHalf))) {
			out[out.length - 1] += char;
			flagHalf = regional ? false : flagHalf;
		} else {
			out.push(char);
			flagHalf = regional;
		}
		joinNext = code === 0x200d;
		if (!regional) flagHalf = false;
	}
	return out;
}

/** Splits into user-perceived characters: an emoji family or a letter with its accent is one. */
export const graphemes: Segment = (text) => {
	if (text === "") return [];
	const seg = intlSegmenter();
	if (!seg) return segmentFallback(text);
	const out: string[] = [];
	for (const part of seg.segment(text)) out.push(part.segment);
	return out;
};
