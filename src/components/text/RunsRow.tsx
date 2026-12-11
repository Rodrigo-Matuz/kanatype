import { useEffect, useState } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { ChallengeLog, ChallengeResult } from "@/lib/storage/challengeLog";
import RunsList from "./RunsList";

/**
 * "Earlier runs (3)" under a text in the library, opened on demand: the runs are read only when
 * the learner opens it, so a long library costs one count query, not one query per text.
 */
export default function RunsRow({
	challenges,
	textId,
	count,
}: {
	challenges: ChallengeLog;
	textId: string;
	count: number;
}) {
	const { t } = useLanguage();
	const [open, setOpen] = useState(false);
	const [runs, setRuns] = useState<ChallengeResult[] | null>(null);
	useEffect(() => {
		// A new run (count changed) makes what was read stale.
		setRuns((current) => (current !== null && current.length >= count ? current : null));
	}, [count]);
	useEffect(() => {
		if (!open || runs !== null) return;
		let cancelled = false;
		void challenges.list({ textId, limit: 8 }).then((list) => {
			if (!cancelled) setRuns(list);
		});
		return () => {
			cancelled = true;
		};
	}, [open, runs, challenges, textId]);
	return (
		<details className="text-runs" onToggle={(event) => setOpen(event.currentTarget.open)}>
			<summary>{t("text.library.runs", { count })}</summary>
			{runs !== null && <RunsList runs={runs} />}
		</details>
	);
}
