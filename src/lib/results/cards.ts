import type { CardReviewResult } from "@/lib/storage/cardReviewLog";
import { localDay } from "@/lib/storage/learningStore";
import type { Mean } from "./typing";

/** A card needs this many reviews in the window before it can be listed as one to work on. */
export const CARD_MIN_REVIEWS = 3;

/** The mean and the count of `values`, or null for an empty list. */
const meanOf = (values: readonly number[]): Mean | null =>
	values.length === 0
		? null
		: { value: values.reduce((a, b) => a + b, 0) / values.length, n: values.length };

/**
 * Counts and averages over a set of card reviews, as returned by `cardTotals`; computed for
 * display and not stored. `typed`, `remembered` and `skipped` add up to `reviews`.
 */
export type CardTotals = {
	reviews: number;
	typed: number;
	remembered: number;
	skipped: number;
	/** Typed or skipped answers where a hint was looked at. */
	hinted: number;
	/** Mean score, 0 to 1. */
	score: Mean | null;
	/** Mean time of "I remember" answers that said yes, in milliseconds. */
	recall: Mean | null;
	/** Different days with a review. */
	days: number;
};

/**
 * Counts and averages over card reviews. `dayOf` turns a review time (epoch ms) into a day, to
 * count the different days; the default is the device-local day. The recall mean uses only the
 * reviews that have a time.
 */
export function cardTotals(
	reviews: readonly CardReviewResult[],
	dayOf: (at: number) => string = localDay,
): CardTotals {
	return {
		reviews: reviews.length,
		typed: reviews.filter((r) => r.mode === "typed").length,
		remembered: reviews.filter((r) => r.mode === "remembered").length,
		skipped: reviews.filter((r) => r.mode === "skipped").length,
		hinted: reviews.filter((r) => r.hinted).length,
		score: meanOf(reviews.map((r) => r.result)),
		recall: meanOf(reviews.flatMap((r) => (r.timeMs === null ? [] : [r.timeMs]))),
		days: new Set(reviews.map((r) => dayOf(r.at))).size,
	};
}

/**
 * One day of card reviews: the number of reviews and their mean score (0 to 1). `day` is a YYYY-
 * MM-DD string.
 */
export type CardDay = { day: string; reviews: number; score: number };

/** One entry per day with reviews, oldest first, with the mean score of the day. */
export function cardsByDay(
	reviews: readonly CardReviewResult[],
	dayOf: (at: number) => string = localDay,
): CardDay[] {
	const days = new Map<string, number[]>();
	for (const review of reviews) {
		const day = dayOf(review.at);
		days.set(day, [...(days.get(day) ?? []), review.result]);
	}
	return [...days.entries()]
		.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
		.map(([day, scores]) => ({
			day,
			reviews: scores.length,
			score: scores.reduce((a, b) => a + b, 0) / scores.length,
		}));
}

/**
 * A card on the "hardest cards" list: its text, how many reviews it had in the window and their
 * mean score (0 to 1).
 */
export type HardCard = { cardId: string; front: string; reviews: number; score: number };

/**
 * The cards with the lowest mean score, among those reviewed at least `CARD_MIN_REVIEWS` times
 * (and still existing: reviews of deleted cards are unnamed and left out). Ties: more reviews first.
 */
export function hardestCards(
	reviews: readonly CardReviewResult[],
	fronts: Readonly<Record<string, string>>,
	limit = 5,
): HardCard[] {
	const byCard = new Map<string, number[]>();
	for (const review of reviews) {
		if (review.cardId === null || fronts[review.cardId] === undefined) continue;
		byCard.set(review.cardId, [...(byCard.get(review.cardId) ?? []), review.result]);
	}
	return [...byCard.entries()]
		.filter(([, scores]) => scores.length >= CARD_MIN_REVIEWS)
		.map(([cardId, scores]) => ({
			cardId,
			front: fronts[cardId],
			reviews: scores.length,
			score: scores.reduce((a, b) => a + b, 0) / scores.length,
		}))
		.sort((a, b) => a.score - b.score || b.reviews - a.reviews || (a.front < b.front ? -1 : 1))
		.slice(0, limit);
}
