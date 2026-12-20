import { DrawnLine } from "@/components/motion/DrawnLine";
import { useElementWidth } from "@/hooks/ui/useElementWidth";
import { useLanguage } from "@/i18n/LanguageProvider";
import { daysBetween, MIN_DAY_POINT, type TrendPoint } from "@/lib/results/stats";
import ChartTable from "./ChartTable";
import { useFormat } from "./format";

const PAD = { left: 40, right: 14, top: 12, bottom: 28 };

/** First-try accuracy for each day with enough answers, as a line. Hand-drawn SVG, one colour. */
export default function TrendChart({
	start,
	end,
	points,
}: {
	start: string;
	end: string;
	points: readonly TrendPoint[];
}) {
	const { t } = useLanguage();
	const f = useFormat();
	const [ref, width] = useElementWidth<HTMLDivElement>();
	const height = Math.min(240, Math.max(170, Math.round(width * 0.4)));
	const plotWidth = Math.max(40, width - PAD.left - PAD.right);
	const plotHeight = height - PAD.top - PAD.bottom;
	const span = Math.max(1, daysBetween(start, end));
	const x = (day: string) => PAD.left + (daysBetween(start, day) / span) * plotWidth;
	const y = (ratio: number) => PAD.top + (1 - ratio) * plotHeight;
	const dots = points.filter((p) => p.accuracy !== null) as (TrendPoint & { accuracy: number })[];
	const line = dots.map((p) => `${x(p.day).toFixed(1)},${y(p.accuracy).toFixed(1)}`).join(" ");
	const label = t("results.trend.alt", {
		from: f.date(start),
		to: f.date(end),
		count: dots.length,
	});
	const thinDays = points.length - dots.length;

	return (
		<div className="results-chart" ref={ref}>
			{dots.length === 0 ? (
				<p className="results-empty">{t("results.trend.none", { min: MIN_DAY_POINT })}</p>
			) : (
				<svg role="img" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
					<title>{label}</title>
					{[0, 0.5, 1].map((tick) => (
						<g key={tick}>
							<line
								className="results-grid-line"
								x1={PAD.left}
								x2={PAD.left + plotWidth}
								y1={y(tick)}
								y2={y(tick)}
							/>
							<text
								className="results-axis"
								x={PAD.left - 6}
								y={y(tick) + 4}
								textAnchor="end"
							>
								{f.percent(tick)}%
							</text>
						</g>
					))}
					{dots.length > 1 && (
						<DrawnLine className="results-line" fill="none" points={line} />
					)}
					{dots.map((p) => (
						<circle
							key={p.day}
							className="results-dot"
							cx={x(p.day)}
							cy={y(p.accuracy)}
							r={4}
						>
							<title>
								{f.date(p.day)}: {f.percent(p.accuracy)}% ({f.number(p.answered)})
							</title>
						</circle>
					))}
					<text className="results-axis" x={PAD.left} y={height - 6} textAnchor="start">
						{f.date(start)}
					</text>
					<text
						className="results-axis"
						x={PAD.left + plotWidth}
						y={height - 6}
						textAnchor="end"
					>
						{f.date(end)}
					</text>
				</svg>
			)}
			{thinDays > 0 && dots.length > 0 && (
				<p className="results-note">{t("results.trend.note", { min: MIN_DAY_POINT })}</p>
			)}
			<ChartTable
				caption={t("results.trend.title")}
				columns={[
					t("results.table.day"),
					t("results.table.answers"),
					t("results.table.firstTry"),
					t("results.table.accuracy"),
				]}
				rows={points.map((p) => [
					f.date(p.day),
					f.number(p.answered),
					f.number(p.firstTryCorrect),
					p.accuracy === null
						? t("results.table.fewer", { min: MIN_DAY_POINT })
						: `${f.percent(p.accuracy)}%`,
				])}
			/>
		</div>
	);
}
