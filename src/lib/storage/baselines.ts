import type { Progress } from "@/lib/adaptive/model";
import type { Baseline, LearningStore } from "./learningStore";

/**
 * What the adaptive model already knew per character before history was recorded: how often it
 * was asked, how often it was forgotten, which wrong answers came up. No dates, because the
 * model does not keep any per answer. Results labels these "before history was recorded".
 */
export function baselinesFrom(progress: Progress): Baseline[] {
	return Object.entries(progress.prompts)
		.filter(([, stats]) => stats.seen > 0)
		.map(([promptKey, stats]) => ({
			promptKey,
			seen: stats.seen,
			lapses: stats.lapses,
			confusions: { ...stats.confusions },
		}))
		.sort((a, b) => a.promptKey.localeCompare(b.promptKey));
}

/** Takes the baselines once, when history is first switched on. Returns true if it did. */
export async function seedBaselinesOnce(
	store: LearningStore,
	progress: Progress,
): Promise<boolean> {
	if (await store.hasSeededBaselines()) return false;
	await store.saveBaselines(baselinesFrom(progress));
	return true;
}
