import type { ReactNode } from "react";
import { DrawnLine } from "@/components/motion/DrawnLine";
import { useElementWidth } from "@/hooks/ui/useElementWidth";
import { daysBetween } from "@/lib/results/stats";
import ChartTable from "./ChartTable";
import { useFormat } from "./format";

const PAD = { left: 44, right: 14, top: 12, bottom: 28 };

/**
 * One dot of a `SeriesChart`: `day` is a YYYY-MM-DD calendar day, `value` is drawn on the
 * 0-to-`top` scale (above `top` it is drawn at the top), and `title` is the hover text of the
 * dot.
 */
export type SeriesPoint = { day: string; value: number; title: string };

/**
 * One value per day as a line of dots, on a 0-to-`top` scale. Hand-drawn SVG, one colour, with the
 * same numbers available as a table.
 */
export default function SeriesChart({
	start,
	end,
	points,
	top,
	tickLabel,
	alt,
	empty,
	caption,
	columns,
	rows,
}: {
	start: string;
	end: string;
	points: readonly SeriesPoint[];
	/** The value at the top of the scale. */
	top: number;
	tickLabel: (value: number) => string;
	alt: string;
	empty: string;
	caption: string;
	columns: readonly string[];
	rows: readonly (readonly ReactNode[])[];
}) {
	const f = useFormat();
	const [ref, width] = useElementWidth<HTMLDivElement>();
	const height = Math.min(240, Math.max(170, Math.round(width * 0.4)));
	const plotWidth = Math.max(40, width - PAD.left - PAD.right);
	const plotHeight = height - PAD.top - PAD.bottom;
	const span = Math.max(1, daysBetween(start, end));
	const x = (day: string) => PAD.left + (daysBetween(start, day) / span) * plotWidth;
	const y = (value: number) => PAD.top + (1 - Math.min(1, value / top)) * plotHeight;
	const line = points.map((p) => `${x(p.day).toFixed(1)},${y(p.value).toFixed(1)}`).join(" ");

	return (
		<div className="results-chart" ref={ref}>
			{points.length === 0 ? (
				<p className="results-empty">{empty}</p>
			) : (
				<svg role="img" width={width} height={height} viewBox={`0 0 ${width} ${height}`}>
					<title>{alt}</title>
					{[0, 0.5, 1].map((share) => (
						<g key={share}>
							<line
								className="results-grid-line"
								x1={PAD.left}
								x2={PAD.left + plotWidth}
								y1={y(top * share)}
								y2={y(top * share)}
							/>
							<text
								className="results-axis"
								x={PAD.left - 6}
								y={y(top * share) + 4}
								textAnchor="end"
							>
								{tickLabel(top * share)}
							</text>
						</g>
					))}
					{points.length > 1 && (
						<DrawnLine className="results-line" fill="none" points={line} />
					)}
					{points.map((p) => (
						<circle
							key={p.day}
							className="results-dot"
							cx={x(p.day)}
							cy={y(p.value)}
							r={4}
						>
							<title>{p.title}</title>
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
			<ChartTable caption={caption} columns={columns} rows={rows} />
		</div>
	);
}
