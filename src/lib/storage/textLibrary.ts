import { newId } from "@/lib/core/id";
import {
	type AddTextInput,
	type AddTextResult,
	deriveTitle,
	MAX_LIBRARY_BYTES,
	MAX_TEXTS,
	prepareText,
	type TextLibrary,
	type TextRecord,
	type TextSource,
	type TextSummary,
	type UpdateTextResult,
} from "@/lib/textTyping/library";
import { queryTerms, textMatches } from "@/lib/textTyping/search";
import { inChunks, inList, type SqlDriver, type SqlRow } from "./sql";

const SUMMARY_COLUMNS = "id, title, source, bytes, graphemes, created_at, last_practiced_at";

/**
 * A text summary (without the content) from a `texts` row; `lastPracticedAt` is null when the
 * column is null.
 */
function toSummary(row: SqlRow): TextSummary {
	return {
		id: String(row.id),
		title: String(row.title),
		source: String(row.source) as TextSource,
		bytes: Number(row.bytes),
		graphemes: Number(row.graphemes),
		createdAt: Number(row.created_at),
		lastPracticedAt: row.last_practiced_at === null ? null : Number(row.last_practiced_at),
	};
}

const RECORD_COLUMNS = `${SUMMARY_COLUMNS}, content`;
const NEWEST_FIRST = "ORDER BY created_at DESC, rowid DESC";

/** A text with its content: the summary plus the `content` column. */
function toRecord(row: SqlRow): TextRecord {
	return { ...toSummary(row), content: String(row.content) };
}

/** Every text with its content, newest first (the order of `list`), in one query. For the export. */
export async function listTextRecords(driver: Pick<SqlDriver, "select">): Promise<TextRecord[]> {
	return (await driver.select(`SELECT ${RECORD_COLUMNS} FROM texts ${NEWEST_FIRST}`)).map(
		toRecord,
	);
}

/** The text library in the local database. */
export function createSqlTextLibrary(
	driver: SqlDriver,
	options: { now?: () => number; uuid?: () => string } = {},
): TextLibrary {
	const now = options.now ?? Date.now;
	const uuid = options.uuid ?? newId;
	return {
		async add(input: AddTextInput): Promise<AddTextResult> {
			const prepared = prepareText(input);
			if (!prepared.ok) return prepared;
			const result = await driver.transaction(async (tx): Promise<AddTextResult> => {
				const same = await tx.select(
					`SELECT ${SUMMARY_COLUMNS} FROM texts WHERE bytes = ? AND content = ? LIMIT 1`,
					[prepared.bytes, prepared.content],
				);
				if (same.length > 0) return { ok: true, text: toSummary(same[0]), duplicate: true };
				const [usage] = await tx.select(
					"SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS total FROM texts",
				);
				if (
					Number(usage.n) >= MAX_TEXTS ||
					Number(usage.total) + prepared.bytes > MAX_LIBRARY_BYTES
				) {
					return { ok: false, reason: "library-full" };
				}
				const id = uuid();
				const at = now();
				await tx.execute(
					"INSERT INTO texts (id, title, source, content, bytes, graphemes, created_at, last_practiced_at, updated_at) VALUES (?,?,?,?,?,?,?,NULL,?)",
					[
						id,
						prepared.title,
						input.source,
						prepared.content,
						prepared.bytes,
						prepared.graphemes,
						at,
						at,
					],
				);
				return {
					ok: true,
					duplicate: false,
					text: {
						id,
						title: prepared.title,
						source: input.source,
						bytes: prepared.bytes,
						graphemes: prepared.graphemes,
						createdAt: at,
						lastPracticedAt: null,
					},
				};
			});
			return result;
		},

		async list() {
			return (
				await driver.select(`SELECT ${SUMMARY_COLUMNS} FROM texts ${NEWEST_FIRST}`)
			).map(toSummary);
		},

		async get(id): Promise<TextRecord | null> {
			const rows = await driver.select(`SELECT ${RECORD_COLUMNS} FROM texts WHERE id = ?`, [
				id,
			]);
			return rows.length === 0 ? null : toRecord(rows[0]);
		},

		async rename(id, title) {
			const clean = title.replace(/\s+/g, " ").trim();
			if (clean === "") return false;
			const result = await driver.execute(
				"UPDATE texts SET title = ?, updated_at = ? WHERE id = ?",
				[deriveTitle("", undefined, clean), now(), id],
			);
			return result.rowsAffected > 0;
		},

		async update(id, patch): Promise<UpdateTextResult> {
			return driver.transaction(async (tx): Promise<UpdateTextResult> => {
				const rows = await tx.select(`SELECT ${SUMMARY_COLUMNS} FROM texts WHERE id = ?`, [
					id,
				]);
				if (rows.length === 0) return { ok: false, reason: "not-found" };
				const current = toSummary(rows[0]);
				let title = current.title;
				if (patch.title !== undefined && patch.title.trim() !== "") {
					title = deriveTitle("", undefined, patch.title);
				}
				let { bytes, graphemes } = current;
				let content: string | null = null;
				if (patch.content !== undefined) {
					const prepared = prepareText({
						content: patch.content,
						source: current.source,
					});
					if (!prepared.ok) return prepared;
					const same = await tx.select(
						"SELECT id FROM texts WHERE bytes = ? AND content = ? AND id <> ? LIMIT 1",
						[prepared.bytes, prepared.content, id],
					);
					if (same.length > 0) return { ok: false, reason: "duplicate" };
					const [usage] = await tx.select(
						"SELECT COALESCE(SUM(bytes), 0) AS total FROM texts WHERE id <> ?",
						[id],
					);
					if (Number(usage.total) + prepared.bytes > MAX_LIBRARY_BYTES) {
						return { ok: false, reason: "library-full" };
					}
					content = prepared.content;
					bytes = prepared.bytes;
					graphemes = prepared.graphemes;
				}
				await tx.execute(
					content === null
						? "UPDATE texts SET title = ?, updated_at = ? WHERE id = ?"
						: "UPDATE texts SET title = ?, content = ?, bytes = ?, graphemes = ?, updated_at = ? WHERE id = ?",
					content === null
						? [title, now(), id]
						: [title, content, bytes, graphemes, now(), id],
				);
				return { ok: true, text: { ...current, title, bytes, graphemes } };
			});
		},

		async remove(id) {
			return (await driver.execute("DELETE FROM texts WHERE id = ?", [id])).rowsAffected > 0;
		},

		async removeMany(ids) {
			const unique = [...new Set(ids)];
			if (unique.length === 0) return 0;
			// One transaction: a failure part-way rolls every chunk back. The typing runs of these
			// texts are unlinked by the foreign key (ON DELETE SET NULL), as with `remove`.
			return driver.transaction(async (tx) => {
				let removed = 0;
				for (const chunk of inChunks(unique)) {
					const where = `id IN (${inList(chunk.length)})`;
					// Counted first: `rowsAffected` may include rows changed by foreign-key actions.
					const [row] = await tx.select(
						`SELECT COUNT(*) AS n FROM texts WHERE ${where}`,
						chunk,
					);
					await tx.execute(`DELETE FROM texts WHERE ${where}`, chunk);
					removed += Number(row.n);
				}
				return removed;
			});
		},

		async search(query) {
			const terms = queryTerms(query);
			if (terms.length === 0) return (await this.list()).map((text) => text.id);
			const rows = await driver.select("SELECT id, title, content FROM texts");
			return rows
				.filter((row) => textMatches(String(row.title), String(row.content), terms))
				.map((row) => String(row.id));
		},

		async removeAll() {
			const result = await driver.execute("DELETE FROM texts");
			await driver.execute("VACUUM").catch(() => undefined);
			return result.rowsAffected;
		},

		async markPracticed(id, at) {
			await driver.execute(
				"UPDATE texts SET last_practiced_at = ?, updated_at = ? WHERE id = ?",
				[at, now(), id],
			);
		},

		async usage() {
			const [row] = await driver.select(
				"SELECT COUNT(*) AS n, COALESCE(SUM(bytes), 0) AS total FROM texts",
			);
			return { count: Number(row.n), bytes: Number(row.total) };
		},
	};
}
