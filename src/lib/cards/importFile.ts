import { decodeText, MAX_FILE_BYTES, MAX_FILES_PER_IMPORT } from "@/lib/textTyping/decode";
import type { AddCardsResult, CardLibrary } from "./library";
import { type ParseIssue, parseCardFile } from "./parse";

/**
 * The outcome of importing one file or one piece of text: the counts of `AddCardsResult` plus the
 * file name, why it failed outright (if it did) and the lines that were skipped. UI-only; nothing
 * here is stored.
 */
export type CardImportItem = {
	name: string;
	/** Why nothing was read from the file at all. */
	failed?: "empty" | "too-large" | "binary" | "undecodable" | "blank" | "unreadable";
	/** Lines or entries that were skipped, with the reason for each. */
	issues: ParseIssue[];
} & AddCardsResult;

const nothing: AddCardsResult = { added: 0, duplicates: 0, skipped: 0 };

/** Cards from text already in memory (pasted, or an example deck). */
export async function importCardText(
	library: CardLibrary,
	name: string,
	text: string,
): Promise<CardImportItem> {
	const parsed = parseCardFile(text);
	const result = parsed.cards.length > 0 ? await library.addMany(parsed.cards) : nothing;
	return { name, issues: parsed.issues, ...result };
}

/** Cards from chosen files (.txt or .json; the encoding is detected like for texts). */
export async function importCardFiles(
	library: CardLibrary,
	files: readonly { name: string; bytes: () => Promise<Uint8Array> }[],
): Promise<{ items: CardImportItem[]; unread: number }> {
	const items: CardImportItem[] = [];
	for (const file of files.slice(0, MAX_FILES_PER_IMPORT)) {
		let bytes: Uint8Array;
		try {
			bytes = await file.bytes();
		} catch {
			items.push({ name: file.name, failed: "unreadable", issues: [], ...nothing });
			continue;
		}
		if (bytes.length > MAX_FILE_BYTES) {
			items.push({ name: file.name, failed: "too-large", issues: [], ...nothing });
			continue;
		}
		const decoded = decodeText(bytes);
		if (!decoded.ok) {
			items.push({ name: file.name, failed: decoded.reason, issues: [], ...nothing });
			continue;
		}
		items.push(await importCardText(library, file.name, decoded.text));
	}
	return { items, unread: Math.max(0, files.length - MAX_FILES_PER_IMPORT) };
}
