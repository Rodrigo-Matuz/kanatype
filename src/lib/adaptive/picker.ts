import type { JapaneseItem } from "@/types";
import { promptKey } from "./keys";
import { type AdaptiveMode, need, type Progress } from "./model";

/**
 * The prompt `pickAdaptive` chose. `review` is true when it came from the due-review or contrast
 * path instead of the weighted draw.
 */
export type AdaptivePick = { item: JapaneseItem; review: boolean };

/** Max share of the last 10 questions that may come from review/contrast, by recent accuracy. */
export function reviewCap(progress: Progress): number {
	const sample = progress.recent.filter((entry) => entry.firstTry !== null).slice(-20);
	if (sample.length < 5) return 0.2;
	const accuracy = sample.filter((entry) => entry.firstTry).length / sample.length;
	// Struggling: ease off reviews so the session doesn't become a wall of misses.
	if (accuracy < 0.7) return 0.1;
	if (accuracy > 0.9) return 0.25;
	return 0.2;
}

/** Draw weight: weak prompts are at most 4× as likely as known ones, so it still feels random. */
export function promptWeight(
	item: JapaneseItem,
	progress: Progress,
	now: number,
	mode: AdaptiveMode = "normal",
	speed = false,
): number {
	const stats = progress.prompts[promptKey(item)];
	// In relearning: the step schedule brings it back (within the review cap), not the draw too.
	if (stats?.dueAt != null) return 1;
	// Aggressive: the weak ones are up to 7× as likely, so the weak spots are unmistakable.
	const [spread, top] = mode === "aggressive" ? [6, 7] : [3, 4];
	// Speed tracking: a slow pair comes up as often as the weakest, however well it is known.
	if (speed && stats?.slow) return top;
	let weight = 1 + spread * need(stats, now) ** 2;
	if (stats && stats.lapses >= 4) weight *= 1.25;
	return Math.min(top, Math.max(1, weight));
}

/** Chance that an aggressive pick takes a prompt that is owed (missed and not yet got right first try). */
export const OWED_CHANCE = 0.8;
/** Chance that an aggressive pick takes a due contrast partner. */
export const PARTNER_CHANCE = 0.7;

/**
 * The aggressive pick (see `AdaptiveMode`). A prompt the learner missed is *owed* until they get it
 * right on the first try, and an owed prompt that is due is taken `OWED_CHANCE` of the time, even
 * straight after the miss, even if it was one of the last few prompts, and whatever share of the
 * session that makes. Look-alikes they picked by mistake follow, then a draw weighted harder
 * towards the weak. Every step is a chance, never a rule, so it does not read as a loop.
 */
function pickAggressive(
	pool: readonly JapaneseItem[],
	progress: Progress,
	previous: JapaneseItem | null,
	now: number,
	random: () => number,
	speed: boolean,
): AdaptivePick {
	const owed = pool
		.map((item) => ({ item, dueAt: progress.prompts[promptKey(item)]?.dueAt ?? null }))
		.filter(
			(entry): entry is { item: JapaneseItem; dueAt: number } =>
				entry.dueAt !== null && entry.dueAt <= progress.counter,
		)
		.sort((a, b) => a.dueAt - b.dueAt);
	if (owed.length > 0 && random() < OWED_CHANCE) return { item: owed[0].item, review: true };

	// Otherwise the usual exclusions apply, so the draw does not repeat what was just asked.
	const previousKey = previous ? promptKey(previous) : null;
	const excluded = new Set(
		progress.recent.slice(-Math.min(3, pool.length - 1)).map((entry) => entry.key),
	);
	if (previousKey) excluded.add(previousKey);
	let candidates = pool.filter((item) => !excluded.has(promptKey(item)));
	if (candidates.length === 0)
		candidates = pool.filter((item) => promptKey(item) !== previousKey);
	if (candidates.length === 0) candidates = [...pool];

	const byKey = new Map(candidates.map((item) => [promptKey(item), item]));
	const partner = progress.contrast.find(
		(entry) => entry.dueAt <= progress.counter && byKey.has(entry.key),
	);
	if (partner && random() < PARTNER_CHANCE) {
		const item = byKey.get(partner.key);
		if (item) return { item, review: true };
	}

	const weights = candidates.map((item) =>
		promptWeight(item, progress, now, "aggressive", speed),
	);
	let target = random() * weights.reduce((sum, weight) => sum + weight, 0);
	for (let index = 0; index < candidates.length; index++) {
		target -= weights[index];
		if (target < 0) return { item: candidates[index], review: false };
	}
	return { item: candidates[candidates.length - 1], review: false };
}

/**
 * Chooses the next prompt from the active pool. Filters still define the pool; progress only
 * reweights inside it, so no review ever pulls in an out-of-pool prompt.
 *
 * 1. Never repeat any of the last 3 prompts.
 * 2. Due review (relearning steps) and contrast partners, capped by `reviewCap` and never twice
 *    in a row, so reinforcement stays subtle.
 * 3. Otherwise a weighted random draw by how likely the learner is to fail each prompt.
 *
 * With `mode` `"aggressive"` the learner's misses are brought back at once and until they are
 * answered right on the first try (`pickAggressive`); `"normal"` is exactly the above.
 */
export function pickAdaptive(
	pool: readonly JapaneseItem[],
	progress: Progress,
	previous: JapaneseItem | null,
	now: number,
	random: () => number = Math.random,
	mode: AdaptiveMode = "normal",
	speed = false,
): AdaptivePick {
	if (pool.length === 0) throw new Error("No characters are available for the selected scripts");
	if (pool.length === 1) return { item: pool[0], review: false };
	if (mode === "aggressive") return pickAggressive(pool, progress, previous, now, random, speed);

	const previousKey = previous ? promptKey(previous) : null;
	const excluded = new Set(
		progress.recent.slice(-Math.min(3, pool.length - 1)).map((entry) => entry.key),
	);
	if (previousKey) excluded.add(previousKey);
	let candidates = pool.filter((item) => !excluded.has(promptKey(item)));
	if (candidates.length === 0)
		candidates = pool.filter((item) => promptKey(item) !== previousKey);
	if (candidates.length === 0) candidates = [...pool];

	const lastTen = progress.recent.slice(-10);
	const reviewShare = lastTen.filter((entry) => entry.review).length / 10;
	const lastWasReview = progress.recent[progress.recent.length - 1]?.review ?? false;
	if (!lastWasReview && reviewShare < reviewCap(progress)) {
		const byKey = new Map(candidates.map((item) => [promptKey(item), item]));
		const partner = progress.contrast.find(
			(entry) => entry.dueAt <= progress.counter && byKey.has(entry.key),
		);
		if (partner && random() < 0.5) {
			const item = byKey.get(partner.key);
			if (item) return { item, review: true };
		}
		const due = candidates
			.map((item) => ({ item, dueAt: progress.prompts[promptKey(item)]?.dueAt ?? null }))
			.filter(
				(entry): entry is { item: JapaneseItem; dueAt: number } =>
					entry.dueAt !== null && entry.dueAt <= progress.counter,
			)
			.sort((a, b) => a.dueAt - b.dueAt);
		if (due.length > 0 && random() < 0.6) return { item: due[0].item, review: true };
	}

	const weights = candidates.map((item) => promptWeight(item, progress, now, mode, speed));
	let target = random() * weights.reduce((sum, weight) => sum + weight, 0);
	for (let index = 0; index < candidates.length; index++) {
		target -= weights[index];
		if (target < 0) return { item: candidates[index], review: false };
	}
	return { item: candidates[candidates.length - 1], review: false };
}
