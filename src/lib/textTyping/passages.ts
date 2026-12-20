import { normalizeText } from "./normalize";
import { graphemes, type Segment } from "./segment";

/**
 * How a text is cut into practice passages: by paragraph, to about `target` characters, or as a
 * whole (see `buildPassages`).
 */
export type PassageLength =
	| { kind: "paragraph" }
	| { kind: "chars"; target: number }
	| { kind: "whole" };

/** The longest a single practice passage is allowed to be, whatever was chosen. */
export const WHOLE_CAP = 3000;
/** A paragraph longer than this is cut at a sentence end even in paragraph mode. */
export const PARAGRAPH_MAX = 1200;

const SENTENCE_END = new Set(["。", "！", "？", "!", "?", ".", "…", "．"]);
const CLOSERS = new Set(["」", "』", "）", ")", "”", "’", '"', "'", "】", "］", "]"]);

/** Settings for `buildPassages`. */
export type PassageOptions = {
	/** Join lines with a space instead of asking for Enter. */
	lineBreaksAsSpaces?: boolean;
	segment?: Segment;
};

/** Cuts `parts` (graphemes of one block) into pieces of about `size`, at sentence ends. */
function splitLong(parts: string[], size: number): string[][] {
	const pieces: string[][] = [];
	let current: string[] = [];
	for (let i = 0; i < parts.length; i++) {
		current.push(parts[i]);
		const ended = SENTENCE_END.has(parts[i]) && !CLOSERS.has(parts[i + 1] ?? "");
		const closed = CLOSERS.has(parts[i]) && SENTENCE_END.has(parts[i - 1] ?? "");
		const spaceBreak = parts[i] === "\n" || parts[i] === " ";
		if (
			(current.length >= size && (ended || closed)) ||
			current.length >= size * 1.5 ||
			(current.length >= size * 1.25 && spaceBreak)
		) {
			pieces.push(current);
			current = [];
		}
	}
	if (current.length > 0) pieces.push(current);
	return pieces.map((piece) => {
		while (piece[0] === "\n" || piece[0] === " ") piece = piece.slice(1);
		while (piece[piece.length - 1] === "\n" || piece[piece.length - 1] === " ")
			piece = piece.slice(0, -1);
		return piece;
	});
}

/**
 * Turns a text into practice passages. Paragraphs are separated by a blank line.
 * - paragraph: one passage per paragraph (very long ones are cut at sentence ends);
 * - chars: paragraphs are joined until the passage has about `target` characters;
 * - whole: the text from the start, up to WHOLE_CAP characters, cut at a sentence end.
 */
export function buildPassages(
	text: string,
	length: PassageLength,
	options: PassageOptions = {},
): string[] {
	const segment = options.segment ?? graphemes;
	const clean = normalizeText(text);
	if (clean === "") return [];
	const paragraphs = clean.split(/\n\n/).filter((p) => p.trim() !== "");
	let passages: string[];
	if (length.kind === "whole") {
		const parts = segment(clean);
		if (parts.length <= WHOLE_CAP) {
			passages = [clean];
		} else {
			const head =
				splitLong(parts, Math.floor(WHOLE_CAP * 0.8))[0] ?? parts.slice(0, WHOLE_CAP);
			passages = [head.slice(0, WHOLE_CAP).join("")];
		}
	} else if (length.kind === "paragraph") {
		passages = paragraphs.flatMap((p) => {
			const parts = segment(p);
			return parts.length <= PARAGRAPH_MAX
				? [p]
				: splitLong(parts, Math.floor(PARAGRAPH_MAX * 0.6)).map((piece) => piece.join(""));
		});
	} else {
		const target = Math.max(20, Math.min(length.target, WHOLE_CAP));
		const blocks = paragraphs.flatMap((p) => {
			const parts = segment(p);
			return parts.length <= target * 1.5
				? [{ text: p, size: parts.length }]
				: splitLong(parts, target).map((piece) => ({
						text: piece.join(""),
						size: piece.length,
					}));
		});
		passages = [];
		let current = "";
		let size = 0;
		for (const block of blocks) {
			current = current === "" ? block.text : `${current}\n\n${block.text}`;
			size += block.size;
			if (size >= target) {
				passages.push(current);
				current = "";
				size = 0;
			}
		}
		if (current !== "") passages.push(current);
	}
	return passages
		.map((p) => (options.lineBreaksAsSpaces ? p.replace(/\n+/g, " ").trim() : p))
		.filter((p) => p !== "");
}

/** A random passage that is not `avoid` (when there is more than one). */
export function pickPassage(passages: readonly string[], random: () => number, avoid = -1): number {
	if (passages.length === 0) return -1;
	if (passages.length === 1) return 0;
	let index = Math.min(passages.length - 1, Math.floor(random() * passages.length));
	if (index === avoid) index = (index + 1) % passages.length;
	return index;
}
