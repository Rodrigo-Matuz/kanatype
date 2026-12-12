import { useLanguage } from "@/i18n/LanguageProvider";
import type { WeekdayRow } from "@/lib/results/stats";
import ChartTable from "./ChartTable";
import { useFormat } from "./format";

/** Answers by weekday as plain bars: what was done, with no judgement of which day is better. */
export default function WeekdayBars({ rows }: { rows: readonly WeekdayRow[] }) {
	const { t } = useLanguage();
	const f = useFormat();
	const most = Math.max(1, ...rows.map((row) => row.answered));
	return (
		<div className="results-bars-block">
			<ul className="results-bars">
				{rows.map((row) => (
					<li key={row.weekday}>
						<span className="results-bar-label">{f.weekday(row.weekday)}</span>
						<span className="results-bar-track" aria-hidden="true">
							<span
								className="results-bar-fill"
								style={{ width: `${(row.answered / most) * 100}%` }}
							/>
						</span>
						<span className="results-bar-value">
							{row.days === 0
								? t("results.weekday.none")
								: t("results.weekday.detail", {
										answers: f.number(row.answered),
										days: f.number(row.days),
									})}
						</span>
					</li>
				))}
			</ul>
			<ChartTable
				caption={t("results.weekday.title")}
				columns={[
					t("results.weekday.col"),
					t("results.table.answers"),
					t("results.weekday.days"),
				]}
				rows={rows.map((row) => [
					f.weekday(row.weekday),
					f.number(row.answered),
					f.number(row.days),
				])}
			/>
		</div>
	);
}
