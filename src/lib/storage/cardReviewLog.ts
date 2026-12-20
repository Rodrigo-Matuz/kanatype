import { newId } from "@/lib/core/id";
import type { SqlDriver, SqlRow } from "./sql";

/** How a card was answered: typed in, "I remember" yes or no, or skipped. */
export type ReviewMode = "typed" | "remembered" | "skipped";

/** One answer to a card, as kept in the history. No wording, folder or typed text. */
export type CardReviewResult = {
	id: string;
	/** The card; null once that card has been deleted. */
	cardId: string | null;
	at: number;
	mode: ReviewMode;
	/** 0 to 1: how well the card was known this time. */
	result: number;
	/** The card had not been answered yet in this review. */
	firstTry: boolean;
	/** A hint was looked at. */
	hinted: boolean;
	/** How long an "I remember" yes took, in milliseconds; null for every other answer. */
	timeMs: number | null;
};

/**
 * What `CardReviewLog.record` takes: a `CardReviewResult` without its `id`, which the log makes.
 */
export type CardReviewInput = Omit<CardReviewResult, "id">;

/**
 * The history of answers to cards, in the `card_reviews` table. It keeps no card wording or typed
 * text. `createCardReviewLog` is the SQL implementation.
 */
export interface CardReviewLog {
	record(input: CardReviewInput): Promise<CardReviewResult>;
	/** Newest first, for one card or for all. */
	list(options?: { cardId?: string; limit?: number }): Promise<CardReviewResult[]>;
	count(): Promise<number>;
	/** When every review was made, oldest first (for the calendar and streak). */
	times(): Promise<number[]>;
	/** Reviews older than `before` are deleted; returns how many. */
	purgeBefore(before: number): Promise<number>;
}

const MODES: readonly ReviewMode[] = ["typed", "remembered", "skipped"];

/**
 * A review from a `card_reviews` row. An unknown mode is read as `typed`, and `cardId` is null
 * when the card was deleted.
 */
export function toReviewRow(row: SqlRow): CardReviewResult {
	const mode = String(row.mode) as ReviewMode;
	return {
		id: String(row.id),
		cardId: row.card_id === null ? null : String(row.card_id),
		at: Number(row.at),
		mode: MODES.includes(mode) ? mode : "typed",
		result: Number(row.result),
		firstTry: Number(row.first_try) === 1,
		hinted: Number(row.hinted) === 1,
		timeMs: row.time_ms === null ? null : Number(row.time_ms),
	};
}

/**
 * The card review log in the local database. `record` clamps the result to 0..1, rounds `at` and
 * `timeMs` to whole milliseconds and keeps a time only for "remembered" answers; `now` stamps
 * `updated_at` and `uuid` makes the ids (both replaceable for tests).
 */
export function createCardReviewLog(
	driver: SqlDriver,
	options: { now?: () => number; uuid?: () => string } = {},
): CardReviewLog {
	const now = options.now ?? Date.now;
	const uuid = options.uuid ?? newId;
	return {
		async record(input) {
			const clamp = (value: number) =>
				Math.min(1, Math.max(0, Number.isFinite(value) ? value : 0));
			const result: CardReviewResult = {
				id: uuid(),
				cardId: input.cardId,
				at: Math.round(input.at),
				mode: input.mode,
				result: clamp(input.result),
				firstTry: input.firstTry,
				hinted: input.hinted,
				// Only a timed "I remember" yes has a time; whole milliseconds.
				timeMs:
					input.mode === "remembered" && input.timeMs !== null
						? Math.max(0, Math.round(input.timeMs))
						: null,
			};
			// The card may have been deleted while it was on screen: then the review is unnamed.
			await driver.execute(
				`INSERT INTO card_reviews (id, card_id, at, mode, result, first_try, hinted, time_ms, updated_at)
				 SELECT ?, (SELECT id FROM cards WHERE id = ?), ?, ?, ?, ?, ?, ?, ?`,
				[
					result.id,
					result.cardId,
					result.at,
					result.mode,
					result.result,
					result.firstTry ? 1 : 0,
					result.hinted ? 1 : 0,
					result.timeMs,
					now(),
				],
			);
			return result;
		},
		async list({ cardId, limit = 50 } = {}) {
			const rows = cardId
				? await driver.select(
						"SELECT * FROM card_reviews WHERE card_id = ? ORDER BY at DESC, rowid DESC LIMIT ?",
						[cardId, limit],
					)
				: await driver.select(
						"SELECT * FROM card_reviews ORDER BY at DESC, rowid DESC LIMIT ?",
						[limit],
					);
			return rows.map(toReviewRow);
		},
		async times() {
			return (await driver.select("SELECT at FROM card_reviews ORDER BY at")).map((row) =>
				Number(row.at),
			);
		},
		async count() {
			return Number(
				(await driver.select("SELECT COUNT(*) AS n FROM card_reviews"))[0]?.n ?? 0,
			);
		},
		async purgeBefore(before) {
			return (await driver.execute("DELETE FROM card_reviews WHERE at < ?", [before]))
				.rowsAffected;
		},
	};
}
