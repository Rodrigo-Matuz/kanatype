import { useLanguage } from "@/i18n/LanguageProvider";
import type { ChallengeResult } from "@/lib/storage/challengeLog";
import { useFormat } from "./format";

const MIN_RUNS = 3;
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length;

/** Typing runs from the text library in the window: how many, and averages once there are enough. */
export default function TypingSummary({ runs }: { runs: readonly ChallengeResult[] }) {
	const { t } = useLanguage();
	const f = useFormat();
	const speeds = runs.flatMap((run) => (run.cpm === null ? [] : [run.cpm]));
	const accuracies = runs.flatMap((run) => (run.accuracy === null ? [] : [run.accuracy]));
	const enough = runs.length >= MIN_RUNS && speeds.length > 0 && accuracies.length > 0;
	return (
		<>
			<dl className="results-tiles">
				<div className="results-tile">
					<dt>{t("results.typing.runs")}</dt>
					<dd className="results-value">{f.number(runs.length)}</dd>
				</div>
				{enough && (
					<>
						<div className="results-tile">
							<dt>{t("results.typing.cpm")}</dt>
							<dd className="results-value">{f.decimal(mean(speeds))}</dd>
							<dd className="results-sub">
								{t("results.typing.sub", { n: f.number(speeds.length) })}
							</dd>
						</div>
						<div className="results-tile">
							<dt>{t("results.typing.accuracy")}</dt>
							<dd className="results-value">{f.percent(mean(accuracies))}%</dd>
							<dd className="results-sub">
								{t("results.typing.sub", { n: f.number(accuracies.length) })}
							</dd>
						</div>
					</>
				)}
			</dl>
			{!enough && (
				<p className="results-note">
					{t("results.typing.thin", { needed: MIN_RUNS, n: f.number(runs.length) })}
				</p>
			)}
		</>
	);
}
