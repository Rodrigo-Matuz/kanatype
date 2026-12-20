import { normalizeText } from "./normalize";

/** The largest file the app reads (2 MB) and the most files taken in one import. */
export const MAX_FILE_BYTES = 2 * 1024 * 1024;
/** The most files read in one import; the rest are left unread. */
export const MAX_FILES_PER_IMPORT = 50;

/**
 * The encodings the learner can pick by hand when automatic detection fails, as passed to
 * `decodeAs`.
 */
export const ENCODINGS = [
	"utf-8",
	"utf-16le",
	"utf-16be",
	"shift_jis",
	"euc-jp",
	"windows-1252",
] as const;
/** One of the `ENCODINGS`, named as `TextDecoder` expects. */
export type Encoding = (typeof ENCODINGS)[number];

/**
 * Why bytes did not become text: no bytes, over `MAX_FILE_BYTES`, not text, no encoding fit, or
 * nothing left after cleaning.
 */
export type DecodeFailure = "empty" | "too-large" | "binary" | "undecodable" | "blank";

/**
 * The result of reading a file's bytes: the cleaned text and the encoding used, or the reason it
 * failed. `bytes` is the size of the input in both cases.
 */
export type Decoded =
	| { ok: true; text: string; encoding: Encoding; bytes: number }
	| { ok: false; reason: DecodeFailure; bytes: number };

/**
 * The bytes decoded as `encoding`, or null when decoding fails: invalid bytes with `fatal` set, or
 * an encoding the runtime does not know.
 */
function tryDecode(bytes: Uint8Array, encoding: Encoding, fatal: boolean): string | null {
	try {
		return new TextDecoder(encoding, { fatal }).decode(bytes);
	} catch {
		return null;
	}
}

/**
 * How much a decoded text looks like real Japanese. Kana and kanji count for it; half-width
 * katakana, box drawing, Greek and Cyrillic (what a wrong guess between Shift_JIS and EUC-JP
 * produces) count against it.
 */
export function japaneseScore(text: string): number {
	let score = 0;
	for (const char of text) {
		const code = char.codePointAt(0) ?? 0;
		if ((code >= 0x3041 && code <= 0x3096) || (code >= 0x30a1 && code <= 0x30fa)) score += 2;
		else if (code >= 0x4e00 && code <= 0x9fff) score += 1;
		else if (code >= 0x3000 && code <= 0x303f) score += 1;
		else if (code >= 0xff61 && code <= 0xff9f) score -= 3;
		else if ((code >= 0x2500 && code <= 0x257f) || (code >= 0x0370 && code <= 0x04ff))
			score -= 2;
		else if (code === 0xfffd) score -= 5;
	}
	return score;
}

/**
 * Wraps decoded text as a result after normalizing it; text that is empty after that is a `blank`
 * failure.
 */
function finish(text: string, encoding: Encoding, bytes: number): Decoded {
	const clean = normalizeText(text);
	if (clean === "") return { ok: false, reason: "blank", bytes };
	return { ok: true, text: clean, encoding, bytes };
}

/** Whether decoded text is mostly control characters, i.e. a binary file that decoded by luck. */
function looksBinary(text: string): boolean {
	let controls = 0;
	for (let i = 0; i < text.length; i++) {
		const code = text.charCodeAt(i);
		if (code < 32 && code !== 10 && code !== 13 && code !== 9) controls += 1;
	}
	return text.length > 0 && controls / text.length > 0.01;
}

/**
 * Reads a file's bytes as text: UTF-8 (with or without a byte order mark), UTF-16 with a byte
 * order mark, then Shift_JIS or EUC-JP, which most old Japanese .txt files use. When nothing
 * decodes cleanly it says so and the learner picks an encoding with `decodeAs`.
 */
export function decodeText(bytes: Uint8Array): Decoded {
	const size = bytes.length;
	if (size === 0) return { ok: false, reason: "empty", bytes: size };
	if (size > MAX_FILE_BYTES) return { ok: false, reason: "too-large", bytes: size };
	if (bytes[0] === 0xff && bytes[1] === 0xfe) {
		const text = tryDecode(bytes, "utf-16le", true);
		return text === null
			? { ok: false, reason: "undecodable", bytes: size }
			: finish(text, "utf-16le", size);
	}
	if (bytes[0] === 0xfe && bytes[1] === 0xff) {
		const text = tryDecode(bytes, "utf-16be", true);
		return text === null
			? { ok: false, reason: "undecodable", bytes: size }
			: finish(text, "utf-16be", size);
	}
	// Without a byte order mark a NUL byte means this is not text (UTF-16 text would have one).
	if (bytes.includes(0)) return { ok: false, reason: "binary", bytes: size };
	const utf8 = tryDecode(bytes, "utf-8", true);
	if (utf8 !== null)
		return looksBinary(utf8)
			? { ok: false, reason: "binary", bytes: size }
			: finish(utf8, "utf-8", size);
	const candidates = (["shift_jis", "euc-jp"] as const)
		.map((encoding) => ({ encoding, text: tryDecode(bytes, encoding, true) }))
		.filter(
			(candidate): candidate is { encoding: "shift_jis" | "euc-jp"; text: string } =>
				candidate.text !== null,
		);
	if (candidates.length === 0) return { ok: false, reason: "undecodable", bytes: size };
	// Shift_JIS wins a tie: it is what Windows wrote.
	const best = candidates.reduce((a, b) =>
		japaneseScore(b.text) > japaneseScore(a.text) ? b : a,
	);
	return looksBinary(best.text)
		? { ok: false, reason: "binary", bytes: size }
		: finish(best.text, best.encoding, size);
}

/** Reads the bytes as the chosen encoding, replacing what does not fit (for the manual override). */
export function decodeAs(bytes: Uint8Array, encoding: Encoding): Decoded {
	const size = bytes.length;
	if (size === 0) return { ok: false, reason: "empty", bytes: size };
	if (size > MAX_FILE_BYTES) return { ok: false, reason: "too-large", bytes: size };
	const text = tryDecode(bytes, encoding, false);
	return text === null
		? { ok: false, reason: "undecodable", bytes: size }
		: finish(text, encoding, size);
}
