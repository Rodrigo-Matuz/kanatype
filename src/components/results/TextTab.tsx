import { useMemo } from "react";
import type { ReadyResults } from "@/hooks/storage/useResults";
import { useLanguage } from "@/i18n/LanguageProvider";
import { typingComparison, typingMisses } from "@/lib/results/insights";
import type { Window } from "@/lib/results/stats";
import Insights from "./Insights";
import TypingSummary from "./TypingSummary";

/** Typing runs through the learner's own texts. */
export default function TextTab({ ready, span }: { ready: ReadyResults; span: Window }) {
	const { t } = useLanguage();
	const { runs, previousRuns } = ready;
	const insights = useMemo(
		() => [...typingComparison(runs, previousRuns), ...typingMisses(runs)],
		[runs, previousRuns],
	);
	if (runs.length === 0) {
		return <p className="results-empty">{t("results.text.none")}</p>;
	}
	return (
		<>
			<section className="results-section" aria-labelledby="results-text-insights">
				<h2 id="results-text-insights">{t("results.insights.title")}</h2>
				<Insights items={insights} />
			</section>
			<section className="results-section" aria-labelledby="results-typing">
				<h2 id="results-typing">{t("results.typing.title")}</h2>
				<TypingSummary runs={runs} titles={ready.titles} span={span} today={ready.today} />
			</section>
		</>
	);
}
