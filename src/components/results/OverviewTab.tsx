import { useMemo } from "react";
import type { ReadyResults } from "@/hooks/useResults";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	activityByDay,
	activityTotal,
	CALENDAR_WEEKS,
	calendar,
	inWindow,
	perDay,
	startOfDay,
	streaks,
	sumTotals,
	type Window,
	windowStart,
} from "@/lib/results/stats";
import { typingTotals } from "@/lib/results/typing";
import { localDay } from "@/lib/storage/learningStore";
import CalendarChart from "./CalendarChart";
import { useFormat } from "./format";

/**
 * All practice side by side: what was done in the window, the days practised and the streak
 * (every kind of practice counts, once each), and the calendar.
 */
export default function OverviewTab({
	ready,
	span,
	streakOn,
}: {
	ready: ReadyResults;
	span: Window;
	streakOn: boolean;
}) {
	const { t } = useLanguage();
	const f = useFormat();
	const { data, runs, runTimes, reviewTimes, today } = ready;
	const view = useMemo(() => {
		const activity = activityByDay(perDay(data.days), runTimes, reviewTimes, localDay);
		const active = new Map<string, { answered: number }>();
		for (const [day, what] of activity) active.set(day, { answered: activityTotal(what) });
		const from = windowStart(span, today);
		const since = from === null ? 0 : startOfDay(from);
		const kana = sumTotals(data.days.filter((row) => inWindow(row.day, span, today)));
		return {
			kana,
			runs: runTimes.filter((at) => at >= since).length,
			reviews: reviewTimes.filter((at) => at >= since).length,
			typingMs: typingTotals(runs).activeMs,
			days: [...active.keys()].filter((day) => inWindow(day, span, today)).length,
			streak: streaks([...active.keys()], today),
			calendar: calendar(active, today, CALENDAR_WEEKS),
		};
	}, [data, runs, runTimes, reviewTimes, span, today]);
	const nothing = view.kana.answered + view.runs + view.reviews === 0;

	return (
		<>
			<dl className="results-tiles">
				<div className="results-tile">
					<dt>{t("results.tile.days")}</dt>
					<dd className="results-value">{f.number(view.days)}</dd>
					<dd className="results-sub">{t("results.overview.daysSub")}</dd>
				</div>
				{streakOn && (
					<div className="results-tile">
						<dt>{t("results.tile.streak")}</dt>
						<dd className="results-value">{f.number(view.streak.current)}</dd>
						<dd className="results-sub">
							{t("results.tile.streak.sub", {
								longest: f.number(view.streak.longest),
							})}
						</dd>
					</div>
				)}
				<div className="results-tile">
					<dt>{t("results.overview.time")}</dt>
					<dd className="results-value">
						{f.duration(view.kana.activeMs + view.typingMs)}
					</dd>
					<dd className="results-sub">{t("results.overview.timeSub")}</dd>
				</div>
				<div className="results-tile">
					<dt>{t("results.overview.answers")}</dt>
					<dd className="results-value">{f.number(view.kana.answered)}</dd>
					<dd className="results-sub">{t("results.overview.answersSub")}</dd>
				</div>
				<div className="results-tile">
					<dt>{t("results.overview.runs")}</dt>
					<dd className="results-value">{f.number(view.runs)}</dd>
					<dd className="results-sub">{t("results.overview.runsSub")}</dd>
				</div>
				<div className="results-tile">
					<dt>{t("results.overview.reviews")}</dt>
					<dd className="results-value">{f.number(view.reviews)}</dd>
					<dd className="results-sub">{t("results.overview.reviewsSub")}</dd>
				</div>
			</dl>
			{nothing && <p className="results-empty">{t("results.state.noneInWindow")}</p>}

			<section className="results-section" aria-labelledby="results-calendar">
				<h2 id="results-calendar">{t("results.calendar.title")}</h2>
				<p className="results-note">
					{t("results.calendar.note", { weeks: CALENDAR_WEEKS })}
				</p>
				<CalendarChart weeks={view.calendar} />
			</section>
		</>
	);
}
