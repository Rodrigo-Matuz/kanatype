import {
	type AddCardsResult,
	type CardLibrary,
	type CardRecord,
	cardBytes,
	contentKey,
	deckKey,
	deckPath,
	MAX_LIBRARY_CARDS,
	summarizeDecks,
} from "@/lib/cards/library";
import { type CardMemory, NEW_MEMORY } from "@/lib/cards/memory";
import { newId } from "@/lib/textTyping/library";
import type { SqlDriver, SqlRow } from "./sql";

const COLUMNS =
	"c.id, c.deck, c.front, c.answers, c.tags, c.created_at, m.strength, m.seen, m.times";

function parseList(text: unknown): string[] {
	try {
		const value = JSON.parse(String(text));
		return Array.isArray(value)
			? value.filter((item): item is string => typeof item === "string")
			: [];
	} catch {
		return [];
	}
}

function parseTimes(text: unknown): number[] {
	try {
		const value = JSON.parse(String(text));
		return Array.isArray(value) ? value.filter((n): n is number => typeof n === "number") : [];
	} catch {
		return [];
	}
}

function toRecord(row: SqlRow): CardRecord {
	const memory: CardMemory =
		row.strength === null || row.strength === undefined
			? { ...NEW_MEMORY, times: [] }
			: {
					strength: Number(row.strength),
					seen: Number(row.seen),
					times: parseTimes(row.times),
				};
	return {
		id: String(row.id),
		deck: deckPath(String(row.deck)),
		front: String(row.front),
		answers: parseList(row.answers),
		tags: parseList(row.tags),
		createdAt: Number(row.created_at),
		memory,
	};
}

/** The deck itself or anything inside it, as a SQL condition and its values. */
function deckCondition(path: readonly string[]): { sql: string; params: (string | number)[] } {
	const key = deckKey(path);
	if (key === "") return { sql: "1 = 1", params: [] };
	// LIKE would treat % and _ in a deck name as wildcards, so compare the prefix as plain text.
	return {
		sql: "(c.deck = ? OR substr(c.deck, 1, ?) = ?)",
		params: [key, key.length + 2, `${key}::`],
	};
}

/** The cards in the local database. */
export function createSqlCardLibrary(
	driver: SqlDriver,
	options: { now?: () => number; uuid?: () => string } = {},
): CardLibrary {
	const now = options.now ?? Date.now;
	const uuid = options.uuid ?? newId;
	return {
		async addMany(cards): Promise<AddCardsResult> {
			return driver.transaction(async (tx) => {
				const result: AddCardsResult = { added: 0, duplicates: 0, skipped: 0 };
				const [{ n }] = await tx.select("SELECT COUNT(*) AS n FROM cards");
				let count = Number(n);
				for (const card of cards) {
					const key = contentKey(card.deck, card.front, card.answers);
					const same = await tx.select("SELECT 1 AS x FROM cards WHERE content_key = ?", [
						key,
					]);
					if (same.length > 0) {
						result.duplicates++;
						continue;
					}
					if (count >= MAX_LIBRARY_CARDS) {
						result.skipped++;
						continue;
					}
					const at = now();
					await tx.execute(
						"INSERT INTO cards (id, deck, front, answers, tags, content_key, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
						[
							uuid(),
							deckKey(card.deck),
							card.front,
							JSON.stringify(card.answers),
							JSON.stringify(card.tags),
							key,
							at,
							at,
						],
					);
					count++;
					result.added++;
				}
				return result;
			});
		},

		async list(filter = {}) {
			const where: string[] = [];
			const params: (string | number)[] = [];
			if (filter.deck) {
				const condition = deckCondition(filter.deck);
				where.push(condition.sql);
				params.push(...condition.params);
			}
			const rows = await driver.select(
				`SELECT ${COLUMNS} FROM cards c LEFT JOIN card_memory m ON m.card_id = c.id ${
					where.length ? `WHERE ${where.join(" AND ")}` : ""
				} ORDER BY c.created_at, c.rowid`,
				params,
			);
			const records = rows.map(toRecord);
			return filter.tag
				? records.filter((card) => card.tags.includes(filter.tag as string))
				: records;
		},

		async decks() {
			const rows = await driver.select("SELECT deck, COUNT(*) AS n FROM cards GROUP BY deck");
			return summarizeDecks(new Map(rows.map((row) => [String(row.deck), Number(row.n)])));
		},

		async tags() {
			const rows = await driver.select("SELECT tags FROM cards WHERE tags <> '[]'");
			return [...new Set(rows.flatMap((row) => parseList(row.tags)))].sort();
		},

		async update(id, patch) {
			const [row] = await driver.select(
				"SELECT deck, front, answers, tags FROM cards WHERE id = ?",
				[id],
			);
			if (!row) return false;
			const next = {
				front: patch.front ?? String(row.front),
				answers: patch.answers ?? parseList(row.answers),
				deck: patch.deck ?? deckPath(String(row.deck)),
				tags: patch.tags ?? parseList(row.tags),
			};
			const key = contentKey(next.deck, next.front, next.answers);
			const clash = await driver.select(
				"SELECT 1 AS x FROM cards WHERE content_key = ? AND id <> ?",
				[key, id],
			);
			if (clash.length > 0) return false;
			const result = await driver.execute(
				"UPDATE cards SET deck = ?, front = ?, answers = ?, tags = ?, content_key = ?, updated_at = ? WHERE id = ?",
				[
					deckKey(next.deck),
					next.front,
					JSON.stringify(next.answers),
					JSON.stringify(next.tags),
					key,
					now(),
					id,
				],
			);
			return result.rowsAffected > 0;
		},

		async remove(id) {
			return (await driver.execute("DELETE FROM cards WHERE id = ?", [id])).rowsAffected > 0;
		},

		async removeDeck(path) {
			const condition = deckCondition(path);
			// The condition names the table as `c`; DELETE has no alias, so match by id.
			const result = await driver.execute(
				`DELETE FROM cards WHERE id IN (SELECT c.id FROM cards c WHERE ${condition.sql})`,
				condition.params,
			);
			return result.rowsAffected;
		},

		async removeAll() {
			const result = await driver.execute("DELETE FROM cards");
			await driver.execute("VACUUM").catch(() => undefined);
			return result.rowsAffected;
		},

		async saveMemory(id, memory) {
			await driver.execute(
				`INSERT INTO card_memory (card_id, strength, seen, times, updated_at)
				 SELECT ?, ?, ?, ?, ? WHERE EXISTS (SELECT 1 FROM cards WHERE id = ?)
				 ON CONFLICT(card_id) DO UPDATE SET strength = excluded.strength, seen = excluded.seen, times = excluded.times, updated_at = excluded.updated_at`,
				[id, memory.strength, memory.seen, JSON.stringify(memory.times), now(), id],
			);
		},

		async resetMemory() {
			await driver.execute("DELETE FROM card_memory");
		},

		async usage() {
			const rows = await driver.select("SELECT front, answers FROM cards");
			return {
				count: rows.length,
				bytes: rows.reduce(
					(sum, row) => sum + cardBytes(String(row.front), parseList(row.answers)),
					0,
				),
			};
		},
	};
}
