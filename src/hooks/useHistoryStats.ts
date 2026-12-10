import { useCallback, useEffect, useState } from "react";
import { capabilities } from "@/lib/platform";
import { historyCreated, recordHistory, usePreference } from "@/lib/preferences";
import { openLearningStore } from "@/lib/storage/database";
import { saveExport } from "@/lib/storage/exportFile";
import type { LearningCounts } from "@/lib/storage/learningStore";

export type HistoryStats =
	| { state: "unsupported" }
	| { state: "empty" }
	| { state: "loading" }
	| { state: "unavailable" }
	| { state: "ready"; counts: LearningCounts; sizeBytes: number; since: number | null };

/**
 * What the history database holds, for the data page. It only opens the database when history is
 * on or a database was created before, so looking at the page never creates one.
 */
export function useHistoryStats(): {
	stats: HistoryStats;
	refresh: () => void;
	deleteAll: () => Promise<boolean>;
	exportAll: () => Promise<"saved" | "cancelled" | "failed">;
} {
	const supported = capabilities().history;
	const [recording] = usePreference(recordHistory);
	const [created] = usePreference(historyCreated);
	const [stats, setStats] = useState<HistoryStats>(
		supported ? { state: "loading" } : { state: "unsupported" },
	);
	const [tick, setTick] = useState(0);
	const refresh = useCallback(() => setTick((value) => value + 1), []);

	// `tick` re-runs the read after a deletion.
	// biome-ignore lint/correctness/useExhaustiveDependencies: tick is the refresh trigger
	useEffect(() => {
		if (!supported) return;
		if (!recording && !created) {
			setStats({ state: "empty" });
			return;
		}
		let cancelled = false;
		(async () => {
			const store = await openLearningStore();
			if (!store) return cancelled || setStats({ state: "unavailable" });
			const [counts, sizeBytes, since] = await Promise.all([
				store.counts(),
				store.sizeBytes(),
				store.historyStartedAt(),
			]);
			if (!cancelled) setStats({ state: "ready", counts, sizeBytes, since });
		})().catch(() => {
			if (!cancelled) setStats({ state: "unavailable" });
		});
		return () => {
			cancelled = true;
		};
	}, [supported, recording, created, tick]);

	const deleteAll = useCallback(async () => {
		try {
			const store = await openLearningStore();
			if (!store) return false;
			await store.deleteAll();
			refresh();
			return true;
		} catch {
			return false;
		}
	}, [refresh]);

	const exportAll = useCallback(async () => {
		try {
			const store = await openLearningStore();
			if (!store) return "failed" as const;
			return await saveExport(await store.exportAll());
		} catch {
			return "failed" as const;
		}
	}, []);

	return { stats, refresh, deleteAll, exportAll };
}
