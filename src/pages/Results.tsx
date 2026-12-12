import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import PlusBanner from "@/components/plus/PlusBanner";
import BarList from "@/components/results/BarList";
import CalendarChart from "@/components/results/CalendarChart";
import CharactersSection from "@/components/results/CharactersSection";
import Definitions from "@/components/results/Definitions";
import { useFormat } from "@/components/results/format";
import Insights from "@/components/results/Insights";
import SeriesChart from "@/components/results/SeriesChart";
import SessionFacts from "@/components/results/SessionFacts";
import Tiles from "@/components/results/Tiles";
import TrendChart from "@/components/results/TrendChart";
import TypingSummary from "@/components/results/TypingSummary";
import WeekdayBars from "@/components/results/WeekdayBars";
import { ScrollToTop } from "@/components/ScrollToTop";
import { SegmentedControl } from "@/components/ui/segmented";
import { type ResultsState, useResults } from "@/hooks/useResults";
import { useLanguage } from "@/i18n/LanguageProvider";
import { showStreak, usePreference } from "@/lib/preferences";
import { comparison, confusions, improvements, rowPatterns } from "@/lib/results/insights";
import {
	byWeekday,
	CALENDAR_WEEKS,
	calendar,
	groupBy,
	inWindow,
	MIN_DAY_POINT,
	perDay,
	previousRange,
	rankCharacters,
	speedTrend,
	streaks,
	sumTotals,
	trend,
	WINDOWS,
	type Window,
} from "@/lib/results/stats";
import { niceMax } from "@/lib/results/typing";

const windowLabels = {
	7: "results.window.d7",
	30: "results.window.d30",
	90: "results.window.d90",
	all: "results.window.all",
} as const;

type Ready = Extract<ResultsState, { state: "ready" }>;

/** Everything shown for a window, worked out once per read. */
function Report({ ready, span, streakOn }: { ready: Ready; span: Window; streakOn: boolean }) {
	const { t } = useLanguage();
	const f = useFormat();
	const { data, insight, runs, titles, today, recording } = ready;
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
			calendar: calendar(days, today, CALENDAR_WEEKS),
			characters,
			insights,
			streak: streaks([...days.keys()], today),
		};
	}, [data, insight, span, today]);
	const empty = view.totals.answered === 0;
	// Someone who has only typed their own texts has no kana or kanji practice to report.
	const onlyTyping = data.days.length === 0;

	if (onlyTyping) {
		return (
			<>
				{!recording && <p className="text-note">{t("results.state.paused")}</p>}
				<section className="results-section" aria-labelledby="results-typing">
					<h2 id="results-typing">{t("results.typing.title")}</h2>
					{runs.length === 0 ? (
						<p className="results-empty">{t("results.state.noneInWindow")}</p>
					) : (
						<TypingSummary runs={runs} titles={titles} span={span} today={today} />
					)}
				</section>
				<Definitions />
			</>
		);
	}

	return (
		<>
			{!recording && <p className="text-note">{t("results.state.paused")}</p>}
			<Tiles
				totals={view.totals}
				sessions={data.sessions}
				daysPractised={view.daysPractised}
				streak={streakOn ? view.streak : null}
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

			<section className="results-section" aria-labelledby="results-calendar">
				<h2 id="results-calendar">{t("results.calendar.title")}</h2>
				<p className="results-note">
					{t("results.calendar.note", { weeks: CALENDAR_WEEKS })}
				</p>
				<CalendarChart weeks={view.calendar} />
			</section>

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

			{runs.length > 0 && (
				<section className="results-section" aria-labelledby="results-typing">
					<h2 id="results-typing">{t("results.typing.title")}</h2>
					<TypingSummary runs={runs} titles={titles} span={span} today={today} />
				</section>
			)}

			<Definitions />
		</>
	);
}

export default function ResultsPage() {
	const { t } = useLanguage();
	const [span, setSpan] = useState<Window>(30);
	const [streakOn] = usePreference(showStreak);
	const state = useResults(span);
	const ready = state.state === "ready" ? state : null;
	const noData = ready !== null && ready.data.days.length === 0 && !ready.hasRuns;

	return (
		<div className="app-shell settings-shell">
			<PlusBanner />
			<Header mode="results" />
			<main className="settings-main results-main">
				<div className="settings-intro">
					<p className="eyebrow">{t("results.eyebrow")}</p>
					<h1>{t("results.title")}</h1>
					<p>{t("results.intro")}</p>
				</div>

				{state.state === "unsupported" && (
					<p className="text-note">{t("results.state.browser")}</p>
				)}
				{(state.state === "off" || (ready && noData && !ready.recording)) && (
					<p className="text-note">
						{t("results.state.off")}{" "}
						<Link to="/settings">{t("results.state.settings")}</Link>
					</p>
				)}
				{state.state === "loading" && (
					<p className="text-hint">{t("results.state.loading")}</p>
				)}
				{state.state === "unavailable" && (
					<output className="text-hint">
						{t("results.state.unavailable")}{" "}
						<Link to="/settings/data">{t("settings.history.details")}</Link>
					</output>
				)}
				{ready && noData && ready.recording && (
					<p className="text-note">{t("results.state.empty")}</p>
				)}

				{ready && !noData && (
					<>
						<SegmentedControl
							className="settings-control results-window"
							legend={t("results.window.legend")}
							value={String(span)}
							onChange={(next) =>
								setSpan(next === "all" ? "all" : (Number(next) as Window))
							}
							options={WINDOWS.map((value) => ({
								value: String(value),
								label: t(windowLabels[value]),
							}))}
						/>
						<Report ready={ready} span={span} streakOn={streakOn} />
					</>
				)}
			</main>
			<ScrollToTop />
		</div>
	);
}
