import { useMemo } from "react";
import BarList from "@/components/results/BarList";
import CharactersSection from "@/components/results/CharactersSection";
import { useFormat } from "@/components/results/format";
import Insights from "@/components/results/Insights";
import SeriesChart from "@/components/results/SeriesChart";
import SessionFacts from "@/components/results/SessionFacts";
import Tiles from "@/components/results/Tiles";
import TrendChart from "@/components/results/TrendChart";
import WeekdayBars from "@/components/results/WeekdayBars";
import type { ReadyResults as Ready } from "@/hooks/storage/useResults";
import { useLanguage } from "@/i18n/LanguageProvider";
import { comparison, confusions, improvements, rowPatterns } from "@/lib/results/insights";
import {
	byWeekday,
	groupBy,
	inWindow,
	MIN_DAY_POINT,
	perDay,
	previousRange,
	rankCharacters,
	speedTrend,
	sumTotals,
	trend,
	type Window,
} from "@/lib/results/stats";
import { niceMax } from "@/lib/results/typing";

/** Kana and kanji practice in the window, worked out once per read. */
export default function KanaTab({ ready, span }: { ready: Ready; span: Window }) {
	const { t } = useLanguage();
	const f = useFormat();
	const { data, insight, today } = ready;
	const view = useMemo(() => {
		const days = perDay(data.days);
		const inside = data.days.filter((row) => inWindow(row.day, span, today));
		const totals = sumTotals(inside);
		const characters = rankCharacters(data.characters);
		const before = previousRange(span, today);
		const previousTotals = sumTotals(
			before ? data.days.filter((row) => row.day >= before.from && row.day <= before.to) : [],
		);
		const insights = [
			...comparison(totals, previousTotals),
			...improvements(data.characters, insight.previous),
			...rowPatterns(data.characters),
			...confusions(insight.mistakes, data.characters),
		];
		return {
			days,
			totals,
			daysPractised: [...days].filter(
				([day, total]) => total.answered > 0 && inWindow(day, span, today),
			).length,
			trend: trend(days, span, today),
			speed: speedTrend(days, span, today),
			weekdays: byWeekday(data.days, span, today),
			scripts: groupBy(data.days, "shownAs", span, today),
			formats: groupBy(data.days, "format", span, today),
			characters,
			insights,
		};
	}, [data, insight, span, today]);
	const empty = view.totals.answered === 0;
	if (data.days.length === 0) return <p className="results-empty">{t("results.kana.none")}</p>;

	return (
		<>
			<Tiles
				totals={view.totals}
				sessions={data.sessions}
				daysPractised={view.daysPractised}
				streak={null}
			/>
			{empty && <p className="results-empty">{t("results.state.noneInWindow")}</p>}

			{!empty && (
				<section className="results-section" aria-labelledby="results-insights">
					<h2 id="results-insights">{t("results.insights.title")}</h2>
					<Insights items={view.insights} />
				</section>
			)}

			{!empty && (
				<section className="results-section" aria-labelledby="results-trend">
					<h2 id="results-trend">{t("results.trend.title")}</h2>
					<TrendChart
						start={view.trend.start}
						end={view.trend.end}
						points={view.trend.points}
					/>
				</section>
			)}

			{!empty && (
				<section className="results-section" aria-labelledby="results-speed">
					<h2 id="results-speed">{t("results.speedTrend.title")}</h2>
					<p className="results-note">
						{t("results.speedTrend.note", { min: MIN_DAY_POINT })}
					</p>
					<SeriesChart
						start={view.speed.start}
						end={view.speed.end}
						top={niceMax(
							Math.max(0, ...view.speed.points.map((p) => (p.ms ?? 0) / 1000)),
						)}
						points={view.speed.points.flatMap((p) =>
							p.ms === null
								? []
								: [
										{
											day: p.day,
											value: p.ms / 1000,
											title: t("results.speedTrend.point", {
												date: f.date(p.day),
												value: f.decimal(p.ms / 1000),
												n: f.number(p.timed),
											}),
										},
									],
						)}
						tickLabel={(value) => `${f.decimal(value)} s`}
						alt={t("results.speedTrend.alt", {
							from: f.date(view.speed.start),
							to: f.date(view.speed.end),
							count: view.speed.points.filter((p) => p.ms !== null).length,
						})}
						empty={t("results.speedTrend.none", { min: MIN_DAY_POINT })}
						caption={t("results.speedTrend.title")}
						columns={[
							t("results.table.day"),
							t("results.speedTrend.timed"),
							t("results.table.speed"),
						]}
						rows={view.speed.points.map((p) => [
							f.date(p.day),
							f.number(p.timed),
							p.ms === null
								? t("results.table.fewer", { min: MIN_DAY_POINT })
								: `${f.decimal(p.ms / 1000)} s`,
						])}
					/>
				</section>
			)}

			{!empty && (
				<section className="results-section" aria-labelledby="results-sessions">
					<h2 id="results-sessions">{t("results.sessions.title")}</h2>
					<SessionFacts stats={data.sessionStats} />
				</section>
			)}

			{!empty && (
				<section className="results-section" aria-labelledby="results-weekday">
					<h2 id="results-weekday">{t("results.weekday.title")}</h2>
					<p className="results-note">{t("results.weekday.note")}</p>
					<WeekdayBars rows={view.weekdays} />
				</section>
			)}

			{!empty && (
				<div className="results-pair">
					<section className="results-section" aria-labelledby="results-script">
						<h2 id="results-script">{t("results.script.title")}</h2>
						<BarList
							title={t("results.script.title")}
							groups={view.scripts}
							labelOf={(key) => t(`results.script.${key as "hiragana"}`)}
						/>
					</section>
					<section className="results-section" aria-labelledby="results-mode">
						<h2 id="results-mode">{t("results.mode.title")}</h2>
						<p className="results-note">{t("results.mode.note")}</p>
						<BarList
							title={t("results.mode.title")}
							groups={view.formats}
							labelOf={(key) => t(`results.format.${key as "type"}`)}
						/>
					</section>
				</div>
			)}
			{!empty && <p className="results-note">{t("results.bar.note")}</p>}

			<section className="results-section" aria-labelledby="results-chars">
				<h2 id="results-chars">{t("results.chars.title")}</h2>
				{view.characters.all.length === 0 ? (
					<p className="results-empty">{t("results.state.noneInWindow")}</p>
				) : (
					<CharactersSection
						report={view.characters}
						baselines={data.baselines}
						allTime={span === "all"}
					/>
				)}
			</section>
		</>
	);
}
