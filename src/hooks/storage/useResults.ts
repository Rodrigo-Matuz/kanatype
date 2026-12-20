import { useEffect, useState } from "react";
import { historyCreated, recordHistory, usePreference } from "@/lib/core/preferences";
import { flushPendingWrites } from "@/lib/platform/closeFlush";
import { capabilities } from "@/lib/platform/platform";
import { previousRange, startOfDay, type Window, windowStart } from "@/lib/results/stats";
import type { CardReviewResult } from "@/lib/storage/cardReviewLog";
import type { ChallengeResult } from "@/lib/storage/challengeLog";
import { onLearningDataChanged } from "@/lib/storage/changes";
import {
	type DatabaseProblem,
	databaseStatus,
	openLearningStore,
	useDatabaseStatus,
} from "@/lib/storage/database";
import { type InsightData, localDay, type ResultsData } from "@/lib/storage/learningStore";

/**
 * What the Results page has to show: `unsupported` (browser), `off` (no history), `loading`,
 * `unavailable` (with the problem), or `ready` with everything read for the chosen window and
 * the period before it.
 */
export type ResultsState =
	/** The browser version keeps no history. */
	| { state: "unsupported" }
	/** History is off and no database was ever created: nothing to read. */
	| { state: "off" }
	| { state: "loading" }
	| { state: "unavailable"; problem: DatabaseProblem }
	| {
			state: "ready";
			data: ResultsData;
			insight: InsightData;
			runs: ChallengeResult[];
			/** The typing runs and card reviews of the period before the window, for comparisons. */
			previousRuns: ChallengeResult[];
			previousReviews: CardReviewResult[];
			/** Titles of the texts the runs came from; a deleted text has none. */
			titles: Record<string, string>;
			/** Any typing run at all, in any window. */
			hasRuns: boolean;
			/** When every typing run and card review was made, for the calendar and streak. */
			/** The card reviews inside the window, newest first, and the front of each card by id. */
			reviews: CardReviewResult[];
			cardFronts: Record<string, string>;
			runTimes: number[];
			reviewTimes: number[];
			today: string;
			recording: boolean;
	  };

/**
 * The `ready` case of `ResultsState`, for components that are only rendered once the data is
 * there.
 */
export type ReadyResults = Extract<ResultsState, { state: "ready" }>;

/**
 * What the history holds, for the Results page. It never creates a database: with history off and
 * no database made before, it reports "off". It reads again when the window changes and when the
 * learning data is deleted, so a deletion empties the page at once.
 */
export function useResults(span: Window): ResultsState {
	const supported = capabilities().history;
	const [recording] = usePreference(recordHistory);
	const [created] = usePreference(historyCreated);
	const broken = useDatabaseStatus().state === "unavailable";
	const [state, setState] = useState<ResultsState>(
		supported ? { state: "loading" } : { state: "unsupported" },
	);
	const [tick, setTick] = useState(0);

	useEffect(() => onLearningDataChanged(() => setTick((value) => value + 1)), []);

	// `tick` re-runs the read after a deletion.
	// biome-ignore lint/correctness/useExhaustiveDependencies: tick is the refresh trigger
	useEffect(() => {
		if (!supported) return;
		if (!recording && !created && !broken) {
			setState({ state: "off" });
			return;
		}
		let cancelled = false;
		const unavailable = (): ResultsState => {
			const status = databaseStatus();
			return {
				state: "unavailable",
				problem: status.state === "unavailable" ? status.problem : "unreachable",
			};
		};
		(async () => {
			// Answers from the last few seconds are still buffered: write them first.
			await flushPendingWrites();
			const store = await openLearningStore();
			if (cancelled) return;
			if (!store) {
				setState(unavailable());
				return;
			}
			const today = localDay(Date.now());
			const start = windowStart(span, today);
			const sinceAt = start === null ? null : startOfDay(start);
			const data = await store.readResults(sinceAt);
			const before = previousRange(span, today);
			const insight = await store.readInsightData(
				sinceAt ?? 0,
				before ? startOfDay(before.from) : null,
			);
			const windowFrom = sinceAt ?? 0;
			const previousStart = before ? startOfDay(before.from) : null;
			const inPrevious = (at: number) =>
				previousStart !== null && at >= previousStart && at < windowFrom;
			const allRuns = await store.challenges.list({ limit: 5000 });
			const runs = allRuns.filter((run) => run.at >= windowFrom);
			const previousRuns = allRuns.filter((run) => inPrevious(run.at));
			const runTimes = await store.challenges.times();
			const reviewTimes = await store.cardReviews.times();
			const hasRuns = runTimes.length > 0;
			const allReviews =
				reviewTimes.length === 0 ? [] : await store.cardReviews.list({ limit: 200_000 });
			const reviews = allReviews.filter((review) => review.at >= windowFrom);
			const previousReviews = allReviews.filter((review) => inPrevious(review.at));
			const cardFronts: Record<string, string> = {};
			if (reviews.length > 0 || previousReviews.length > 0) {
				for (const card of await store.cards.list()) cardFronts[card.id] = card.front;
			}
			const titles: Record<string, string> = {};
			if (runs.length > 0) {
				for (const text of await store.texts.list()) titles[text.id] = text.title;
			}
			if (!cancelled) {
				setState({
					state: "ready",
					data,
					insight,
					runs,
					previousRuns,
					previousReviews,
					titles,
					hasRuns,
					reviews,
					cardFronts,
					runTimes,
					reviewTimes,
					today,
					recording,
				});
			}
		})().catch(() => {
			if (!cancelled) setState(unavailable());
		});
		return () => {
			cancelled = true;
		};
	}, [supported, recording, created, broken, span, tick]);

	return state;
}
