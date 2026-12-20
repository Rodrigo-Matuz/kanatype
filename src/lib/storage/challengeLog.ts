import { newId } from "@/lib/core/id";
import type { TypingMetrics } from "@/lib/textTyping/typing";
import type { SqlDriver, SqlRow } from "./sql";

/** One finished or stopped run through a passage, as kept in the history. */
export type ChallengeResult = {
	id: string;
	/** The text it was typed from; null once that text has been deleted. */
	textId: string | null;
	at: number;
	characters: number;
	typed: number;
	correct: number;
	incorrect: number;
	corrected: number;
	deleted: number;
	activeMs: number;
	idleMs: number;
	cpm: number | null;
	wpm5: number | null;
	accuracy: number | null;
	completed: boolean;
	errorGraphemes: { grapheme: string; count: number }[];
};

/**
 * A typing run to record: the text it was typed from (null for none), when it ended in epoch ms,
 * and its typing metrics.
 */
export type ChallengeInput = { textId: string | null; at: number; metrics: TypingMetrics };

/**
 * A run result from typing metrics and the given `id`: active and idle time are rounded to whole
 * milliseconds and only the first 20 missed characters are kept.
 */
export function toChallengeResult(input: ChallengeInput, id: string): ChallengeResult {
	const m = input.metrics;
	return {
		id,
		textId: input.textId,
		at: input.at,
		characters: m.characters,
		typed: m.typed,
		correct: m.correct,
		incorrect: m.incorrect,
		corrected: m.corrected,
		deleted: m.deleted,
		activeMs: Math.round(m.activeMs),
		idleMs: Math.round(m.idleMs),
		cpm: m.cpm,
		wpm5: m.wpm5,
		accuracy: m.accuracy,
		completed: m.completed,
		errorGraphemes: m.errorGraphemes.slice(0, 20),
	};
}

/**
 * The history of typing runs, in the `text_challenges` table. `createChallengeLog` is the SQL
 * implementation.
 */
export interface ChallengeLog {
	record(input: ChallengeInput): Promise<ChallengeResult>;
	/** Newest first, for one text or for all. */
	list(options?: { textId?: string; limit?: number }): Promise<ChallengeResult[]>;
	count(): Promise<number>;
	/** When every run was made, oldest first (for the calendar and streak). */
	times(): Promise<number[]>;
	/** How many runs each text has (texts without runs are absent). */
	countsByText(): Promise<Record<string, number>>;
}

/**
 * The missed characters from their JSON text; entries of the wrong shape are dropped, and
 * anything that is not a JSON array gives an empty list.
 */
function parseErrors(value: unknown): ChallengeResult["errorGraphemes"] {
	try {
		const parsed = JSON.parse(String(value));
		return Array.isArray(parsed)
			? parsed.filter(
					(e) => e && typeof e.grapheme === "string" && typeof e.count === "number",
				)
			: [];
	} catch {
		return [];
	}
}

/** A database value as a number, keeping null as null. */
const num = (value: unknown) => (value === null ? null : Number(value));

/** A run from a `text_challenges` row; `textId` is null when the text was deleted. */
export function toResultRow(row: SqlRow): ChallengeResult {
	return {
		id: String(row.id),
		textId: row.text_id === null ? null : String(row.text_id),
		at: Number(row.at),
		characters: Number(row.characters),
		typed: Number(row.typed),
		correct: Number(row.correct),
		incorrect: Number(row.incorrect),
		corrected: Number(row.corrected),
		deleted: Number(row.deleted),
		activeMs: Number(row.active_ms),
		idleMs: Number(row.idle_ms),
		cpm: num(row.cpm),
		wpm5: num(row.wpm5),
		accuracy: num(row.accuracy),
		completed: Number(row.completed) === 1,
		errorGraphemes: parseErrors(row.error_graphemes),
	};
}

/**
 * The typing run log in the local database. `now` stamps `updated_at` and `uuid` makes the ids
 * (both replaceable for tests); `list` gives the newest first, 50 by default.
 */
export function createChallengeLog(
	driver: SqlDriver,
	options: { now?: () => number; uuid?: () => string } = {},
): ChallengeLog {
	const now = options.now ?? Date.now;
	const uuid = options.uuid ?? newId;
	return {
		async record(input) {
			const result = toChallengeResult(input, uuid());
			await driver.execute(
				`INSERT INTO text_challenges (id, text_id, at, characters, typed, correct, incorrect, corrected, deleted, active_ms, idle_ms, cpm, wpm5, accuracy, completed, error_graphemes, updated_at)
				VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
				[
					result.id,
					result.textId,
					result.at,
					result.characters,
					result.typed,
					result.correct,
					result.incorrect,
					result.corrected,
					result.deleted,
					result.activeMs,
					result.idleMs,
					result.cpm,
					result.wpm5,
					result.accuracy,
					result.completed ? 1 : 0,
					JSON.stringify(result.errorGraphemes),
					now(),
				],
			);
			return result;
		},
		async list({ textId, limit = 50 } = {}) {
			const rows = textId
				? await driver.select(
						"SELECT * FROM text_challenges WHERE text_id = ? ORDER BY at DESC, rowid DESC LIMIT ?",
						[textId, limit],
					)
				: await driver.select(
						"SELECT * FROM text_challenges ORDER BY at DESC, rowid DESC LIMIT ?",
						[limit],
					);
			return rows.map(toResultRow);
		},
		async countsByText() {
			const rows = await driver.select(
				"SELECT text_id, COUNT(*) AS n FROM text_challenges WHERE text_id IS NOT NULL GROUP BY text_id",
			);
			return Object.fromEntries(rows.map((row) => [String(row.text_id), Number(row.n)]));
		},
		async times() {
			return (await driver.select("SELECT at FROM text_challenges ORDER BY at")).map((row) =>
				Number(row.at),
			);
		},
		async count() {
			return Number(
				(await driver.select("SELECT COUNT(*) AS n FROM text_challenges"))[0]?.n ?? 0,
			);
		},
	};
}
