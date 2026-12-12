import { useMemo } from "react";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Window, windowStart } from "@/lib/results/stats";
import {
	byText,
	missedCharacters,
	niceMax,
	TYPING_MIN_RUNS,
	typingByDay,
	typingTotals,
} from "@/lib/results/typing";
import type { ChallengeResult } from "@/lib/storage/challengeLog";
import { localDay } from "@/lib/storage/learningStore";
import { useFormat } from "./format";
import SeriesChart from "./SeriesChart";

type Props = {
	runs: readonly ChallengeResult[];
	/** Text titles by id; a text that has been deleted has none. */
	titles: Readonly<Record<string, string>>;
	span: Window;
	today: string;
};

/**
 * Typing runs from the text library in the window: totals, speed and accuracy over time, the
 * characters missed most, and how each text went. Averages need a few runs; sums never do.
 */
export default function TypingSummary({ runs, titles, span, today }: Props) {
	const { t } = useLanguage();
	const f = useFormat();
	const view = useMemo(() => {
		const days = typingByDay(runs);
		return {
			totals: typingTotals(runs),
			days,
			start: windowStart(span, today) ?? days[0]?.day ?? today,
			missed: missedCharacters(runs),
			texts: byText(runs, titles),
		};
	}, [runs, titles, span, today]);
	const { totals, days } = view;
	const enough =
		totals.runs >= TYPING_MIN_RUNS && totals.cpm !== null && totals.accuracy !== null;
	const speedDays = days.filter((d) => d.cpm !== null) as ((typeof days)[number] & {
		cpm: number;
	})[];
	const accuracyDays = days.filter((d) => d.accuracy !== null) as ((typeof days)[number] & {
		accuracy: number;
	})[];
	const speedTop = niceMax(Math.max(0, ...speedDays.map((d) => d.cpm)));

	return (
		<>
			<dl className="results-tiles">
				<div className="results-tile">
					<dt>{t("results.typing.runs")}</dt>
					<dd className="results-value">{f.number(totals.runs)}</dd>
					<dd className="results-sub">
						{t("results.typing.finishedSub", {
							n: f.number(totals.completed),
							total: f.number(totals.runs),
						})}
					</dd>
				</div>
				<div className="results-tile">
					<dt>{t("results.typing.time")}</dt>
					<dd className="results-value">{f.duration(totals.activeMs)}</dd>
					<dd className="results-sub">
						{t("results.typing.typedSub", { n: f.number(totals.typed) })}
					</dd>
				</div>
				{totals.bestCpm !== null && (
					<div className="results-tile">
						<dt>{t("results.typing.best")}</dt>
						<dd className="results-value">{f.decimal(totals.bestCpm)}</dd>
						<dd className="results-sub">{t("results.typing.bestSub")}</dd>
					</div>
				)}
				{enough && totals.cpm && totals.accuracy && (
					<>
						<div className="results-tile">
							<dt>{t("results.typing.cpm")}</dt>
							<dd className="results-value">{f.decimal(totals.cpm.value)}</dd>
							<dd className="results-sub">
								{t("results.typing.sub", { n: f.number(totals.cpm.n) })}
							</dd>
						</div>
						<div className="results-tile">
							<dt>{t("results.typing.accuracy")}</dt>
							<dd className="results-value">{f.percent(totals.accuracy.value)}%</dd>
							<dd className="results-sub">
								{t("results.typing.sub", { n: f.number(totals.accuracy.n) })}
							</dd>
						</div>
					</>
				)}
			</dl>
			{!enough && (
				<p className="results-note">
					{t("results.typing.thin", {
						needed: TYPING_MIN_RUNS,
						n: f.number(totals.runs),
					})}
				</p>
			)}

			<h3 className="results-subtitle">{t("results.typing.speedTitle")}</h3>
			<p className="results-note">{t("results.typing.dayNote")}</p>
			<SeriesChart
				start={view.start}
				end={today}
				top={speedTop}
				points={speedDays.map((d) => ({
					day: d.day,
					value: d.cpm,
					title: t("results.typing.speedPoint", {
						date: f.date(d.day),
						value: f.decimal(d.cpm),
						runs: f.number(d.runs),
					}),
				}))}
				tickLabel={(value) => f.number(value)}
				alt={t("results.typing.speedAlt", {
					from: f.date(view.start),
					to: f.date(today),
					count: speedDays.length,
				})}
				empty={t("results.typing.none")}
				caption={t("results.typing.speedTitle")}
				columns={[
					t("results.table.day"),
					t("results.typing.runs"),
					t("results.typing.cpm"),
				]}
				rows={days.map((d) => [
					f.date(d.day),
					f.number(d.runs),
					d.cpm === null ? t("results.typing.noSpeed") : f.decimal(d.cpm),
				])}
			/>

			<h3 className="results-subtitle">{t("results.typing.accuracyTitle")}</h3>
			<SeriesChart
				start={view.start}
				end={today}
				top={1}
				points={accuracyDays.map((d) => ({
					day: d.day,
					value: d.accuracy,
					title: t("results.typing.accuracyPoint", {
						date: f.date(d.day),
						value: f.percent(d.accuracy),
						runs: f.number(d.runs),
					}),
				}))}
				tickLabel={(value) => `${f.percent(value)}%`}
				alt={t("results.typing.accuracyAlt", {
					from: f.date(view.start),
					to: f.date(today),
					count: accuracyDays.length,
				})}
				empty={t("results.typing.none")}
				caption={t("results.typing.accuracyTitle")}
				columns={[
					t("results.table.day"),
					t("results.typing.runs"),
					t("results.typing.accuracy"),
				]}
				rows={days.map((d) => [
					f.date(d.day),
					f.number(d.runs),
					d.accuracy === null ? t("results.typing.noSpeed") : `${f.percent(d.accuracy)}%`,
				])}
			/>

			{view.missed.length > 0 && (
				<>
					<h3 className="results-subtitle">{t("results.typing.missedTitle")}</h3>
					<p className="results-note">{t("results.typing.missedNote")}</p>
					<ul className="results-missed">
						{view.missed.map((row) => (
							<li key={row.grapheme}>
								<span className="results-missed-glyph" lang="ja">
									{row.grapheme}
								</span>
								<span>
									{t("results.typing.missedDetail", {
										count: f.number(row.count),
										runs: f.number(row.runs),
									})}
								</span>
							</li>
						))}
					</ul>
				</>
			)}

			<h3 className="results-subtitle">{t("results.typing.byTextTitle")}</h3>
			<div className="results-table-scroll">
				<table className="results-plain-table">
					<caption>{t("results.typing.byTextTitle")}</caption>
					<thead>
						<tr>
							<th scope="col">{t("results.typing.colText")}</th>
							<th scope="col">{t("results.typing.runs")}</th>
							<th scope="col">{t("results.typing.cpm")}</th>
							<th scope="col">{t("results.typing.accuracy")}</th>
							<th scope="col">{t("results.typing.colLast")}</th>
						</tr>
					</thead>
					<tbody>
						{view.texts.map((row) => (
							<tr key={row.textId ?? "deleted"}>
								<th scope="row">{row.title ?? t("results.typing.deletedText")}</th>
								<td>{f.number(row.runs)}</td>
								<td>{row.cpm === null ? "–" : f.decimal(row.cpm)}</td>
								<td>
									{row.accuracy === null ? "–" : `${f.percent(row.accuracy)}%`}
								</td>
								<td>{f.date(localDay(row.lastAt))}</td>
							</tr>
						))}
					</tbody>
				</table>
			</div>
		</>
	);
}
