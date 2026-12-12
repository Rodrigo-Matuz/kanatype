import { useLanguage } from "@/i18n/LanguageProvider";
import { type Group, speedOf } from "@/lib/results/stats";
import ChartTable from "./ChartTable";
import { useFormat } from "./format";

/**
 * Accuracy per group (a script, an answer mode) as bars. The pale band behind a bar is the likely
 * range, so a short bar of a few answers does not read as a measured fact.
 */
export default function BarList({
	title,
	groups,
	labelOf,
}: {
	title: string;
	groups: readonly Group[];
	labelOf: (key: string) => string;
}) {
	const { t } = useLanguage();
	const f = useFormat();
	return (
		<div className="results-bars-block">
			<ul className="results-bars">
				{groups.map((group) => {
					const accuracy = group.accuracy;
					return (
						<li key={group.key}>
							<span className="results-bar-label">{labelOf(group.key)}</span>
							{accuracy.state === "ok" ? (
								<>
									<span className="results-bar-track" aria-hidden="true">
										<span
											className="results-bar-range"
											style={{
												left: `${accuracy.low * 100}%`,
												width: `${(accuracy.high - accuracy.low) * 100}%`,
											}}
										/>
										<span
											className="results-bar-fill"
											style={{ width: `${accuracy.value * 100}%` }}
										/>
									</span>
									<span className="results-bar-value">
										{t("results.bar.detail", {
											percent: f.percent(accuracy.value),
											n: f.number(accuracy.n),
										})}
									</span>
								</>
							) : (
								<span className="results-bar-value results-thin results-bar-thin">
									{t("results.thin", { n: accuracy.n, needed: accuracy.needed })}
								</span>
							)}
						</li>
					);
				})}
			</ul>
			<ChartTable
				caption={title}
				columns={[
					t("results.table.group"),
					t("results.table.answers"),
					t("results.table.firstTry"),
					t("results.table.accuracy"),
					t("results.table.range"),
					t("results.table.speed"),
					t("results.table.hints"),
					t("results.table.skipped"),
				]}
				rows={groups.map((group) => {
					const a = group.accuracy;
					const speed = speedOf(group.totals);
					return [
						labelOf(group.key),
						f.number(group.totals.answered),
						f.number(group.totals.firstTryCorrect),
						a.state === "ok" ? `${f.percent(a.value)}%` : "–",
						a.state === "ok" ? `${f.percent(a.low)}–${f.percent(a.high)}%` : "–",
						speed.state === "ok" ? `${f.decimal(speed.ms / 1000)} s` : "–",
						f.number(group.totals.hinted),
						f.number(group.totals.skipped),
					];
				})}
			/>
		</div>
	);
}
