import { useElementWidth } from "@/hooks/ui/useElementWidth";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { CalendarCell } from "@/lib/results/stats";
import ChartTable from "./ChartTable";
import { useFormat } from "./format";

const GAP = 3;
const LABEL = 30;

/** Practice by day for the last weeks, a square per day, darker for more answers. */
export default function CalendarChart({ weeks }: { weeks: readonly (CalendarCell | null)[][] }) {
	const { t } = useLanguage();
	const f = useFormat();
	const [ref, width] = useElementWidth<HTMLDivElement>();
	const size = Math.max(7, Math.min(16, Math.floor((width - LABEL) / weeks.length) - GAP));
	const pitch = size + GAP;
	const total = weeks.flat().filter((cell): cell is CalendarCell => cell !== null);
	const practised = total.filter((cell) => cell.answered > 0);
	const label = t("results.calendar.alt", { weeks: weeks.length, days: practised.length });

	return (
		<div className="results-chart" ref={ref}>
			<svg
				role="img"
				width={LABEL + weeks.length * pitch}
				height={7 * pitch}
				viewBox={`0 0 ${LABEL + weeks.length * pitch} ${7 * pitch}`}
			>
				<title>{label}</title>
				{[0, 2, 4].map((weekday) => (
					<text
						key={weekday}
						className="results-axis"
						x={0}
						y={weekday * pitch + size - 1}
						textAnchor="start"
					>
						{f.weekday(weekday)}
					</text>
				))}
				{weeks.map((column, col) =>
					column.map((cell, row) =>
						cell ? (
							<rect
								key={cell.day}
								className={`results-heat results-heat-${cell.level}`}
								x={LABEL + col * pitch}
								y={row * pitch}
								width={size}
								height={size}
								rx={2}
							>
								<title>
									{t("results.calendar.cell", {
										day: f.date(cell.day),
										count: cell.answered,
									})}
								</title>
							</rect>
						) : null,
					),
				)}
			</svg>
			<div className="results-legend" aria-hidden="true">
				<span>{t("results.calendar.less")}</span>
				{[0, 1, 2, 3, 4].map((level) => (
					<span key={level} className={`results-swatch results-swatch-${level}`} />
				))}
				<span>{t("results.calendar.more")}</span>
			</div>
			<ChartTable
				caption={t("results.calendar.title")}
				columns={[t("results.table.day"), t("results.calendar.col")]}
				rows={[...practised]
					.reverse()
					.map((cell) => [f.date(cell.day), f.number(cell.answered)])}
			/>
		</div>
	);
}
