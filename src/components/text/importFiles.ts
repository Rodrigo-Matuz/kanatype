import {
	type DecodeFailure,
	decodeAs,
	decodeText,
	type Encoding,
	MAX_FILE_BYTES,
	MAX_FILES_PER_IMPORT,
} from "@/lib/textTyping/decode";
import type { TextLibrary } from "@/lib/textTyping/library";

/**
 * The result for one file of a text import, as listed to the learner: `name` is the file's name
 * and `outcome` says whether it was added to the library, was already there (`duplicate`), or
 * failed and why.
 */
export type ImportItem = {
	/** Position in this import, so the list keeps its order when an item is retried. */
	key: number;
	name: string;
	outcome:
		| { kind: "added"; textId: string; title: string; encoding: Encoding }
		| { kind: "duplicate"; title: string; encoding: Encoding }
		| { kind: "failed"; reason: DecodeFailure | "unreadable" | "full" };
	/** Kept only while the learner may still choose another encoding for it. */
	bytes?: Uint8Array;
};

/**
 * Saves one decoded file to the library and describes the result. Failures (undecodable, too
 * large, library full, blank) and duplicates come back as outcomes, not exceptions. The file's
 * bytes are kept only when the encoding was guessed, so the learner can pick another one.
 */
async function store(
	library: TextLibrary,
	key: number,
	name: string,
	decoded: ReturnType<typeof decodeText>,
	bytes: Uint8Array,
): Promise<ImportItem> {
	if (!decoded.ok) {
		return {
			key,
			name,
			outcome: { kind: "failed", reason: decoded.reason },
			bytes: decoded.reason === "undecodable" ? bytes : undefined,
		};
	}
	const added = await library.add({ content: decoded.text, source: "file", fileName: name });
	if (!added.ok) {
		return {
			key,
			name,
			outcome: {
				kind: "failed",
				reason:
					added.reason === "library-full"
						? "full"
						: added.reason === "too-large"
							? "too-large"
							: "blank",
			},
		};
	}
	// Japanese encodings are guessed: keep the bytes so the learner can pick another.
	const guessed = decoded.encoding !== "utf-8" && !decoded.encoding.startsWith("utf-16");
	const bytesToKeep = guessed ? bytes : undefined;
	return added.duplicate
		? {
				key,
				name,
				bytes: bytesToKeep,
				outcome: { kind: "duplicate", title: added.text.title, encoding: decoded.encoding },
			}
		: {
				key,
				name,
				bytes: bytesToKeep,
				outcome: {
					kind: "added",
					textId: added.text.id,
					title: added.text.title,
					encoding: decoded.encoding,
				},
			};
}

/** Reads and stores the chosen files, one after another, never more than the import limit. */
export async function importFiles(
	library: TextLibrary,
	files: readonly File[],
): Promise<{ items: ImportItem[]; skipped: number }> {
	const taken = files.slice(0, MAX_FILES_PER_IMPORT);
	const items: ImportItem[] = [];
	for (const [key, file] of taken.entries()) {
		try {
			// The size is known before the bytes are read.
			if (file.size > MAX_FILE_BYTES) {
				items.push({
					key,
					name: file.name,
					outcome: { kind: "failed", reason: "too-large" },
				});
				continue;
			}
			const bytes = new Uint8Array(await file.arrayBuffer());
			items.push(await store(library, key, file.name, decodeText(bytes), bytes));
		} catch {
			items.push({ key, name: file.name, outcome: { kind: "failed", reason: "unreadable" } });
		}
	}
	return { items, skipped: files.length - taken.length };
}

/** Re-reads a kept file with the encoding the learner chose; an earlier wrong reading is removed. */
export async function reimport(
	library: TextLibrary,
	item: ImportItem,
	encoding: Encoding,
): Promise<ImportItem> {
	if (!item.bytes) return item;
	const bytes = item.bytes;
	if (item.outcome.kind === "added") await library.remove(item.outcome.textId);
	const next = await store(library, item.key, item.name, decodeAs(bytes, encoding), bytes);
	// A reading that failed keeps the bytes, so the learner can try yet another encoding.
	return next.outcome.kind === "failed" ? { ...next, bytes } : next;
}
