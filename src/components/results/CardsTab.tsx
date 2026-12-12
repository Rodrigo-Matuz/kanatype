import { useMemo } from "react";
import type { ReadyResults } from "@/hooks/useResults";
import { useLanguage } from "@/i18n/LanguageProvider";
import { CARD_MIN_REVIEWS, cardsByDay, cardTotals, hardestCards } from "@/lib/results/cards";
import { cardChanges, cardComparison } from "@/lib/results/insights";
import { MIN_DAY_POINT, MIN_SAMPLE, type Window, windowStart } from "@/lib/results/stats";
import { useFormat } from "./format";
import Insights from "./Insights";
import SeriesChart from "./SeriesChart";

/** Card revisions in the window: what was answered, how well, and which cards need work. */
export default function CardsTab({ ready, span }: { ready: ReadyResults; span: Window }) {
	const { t } = useLanguage();
	const f = useFormat();
	const { reviews, previousReviews, cardFronts, today } = ready;
	const insights = useMemo(
		() => [
			...cardComparison(reviews, previousReviews),
			...cardChanges(reviews, previousReviews, cardFronts),
		],
		[reviews, previousReviews, cardFronts],
	);
	const view = useMemo(() => {
		const days = cardsByDay(reviews);
		return {
			totals: cardTotals(reviews),
			days,
			start: windowStart(span, today) ?? days[0]?.day ?? today,
			points: days.filter((d) => d.reviews >= MIN_DAY_POINT),
			hard: hardestCards(reviews, cardFronts),
		};
	}, [reviews, cardFronts, span, today]);
	const { totals } = view;

	if (totals.reviews === 0) return <p className="results-empty">{t("results.cards.none")}</p>;

	const thin = (n: number) => t("results.thin", { n, needed: MIN_SAMPLE });
	return (
		<>
			<section className="results-section" aria-labelledby="results-cards-insights">
				<h2 id="results-cards-insights">{t("results.insights.title")}</h2>
				<Insights items={insights} />
			</section>

			<dl className="results-tiles">
				<div className="results-tile">
					<dt>{t("results.cards.reviews")}</dt>
					<dd className="results-value">{f.number(totals.reviews)}</dd>
					<dd className="results-sub">
						{t("results.cards.reviewsSub", {
							typed: f.number(totals.typed),
							remembered: f.number(totals.remembered),
							skipped: f.number(totals.skipped),
						})}
					</dd>
				</div>
				<div className="results-tile">
					<dt>{t("results.cards.score")}</dt>
					{totals.reviews >= MIN_SAMPLE && totals.score ? (
						<>
							<dd className="results-value">{f.percent(totals.score.value)}%</dd>
							<dd className="results-sub">{t("results.cards.scoreSub")}</dd>
						</>
					) : (
						<dd className="results-sub results-thin">{thin(totals.reviews)}</dd>
					)}
				</div>
				<div className="results-tile">
					<dt>{t("results.cards.hints")}</dt>
					<dd className="results-value">{f.number(totals.hinted)}</dd>
					<dd className="results-sub">{t("results.cards.hintsSub")}</dd>
				</div>
				<div className="results-tile">
					<dt>{t("results.cards.recall")}</dt>
					{totals.recall && totals.recall.n >= MIN_SAMPLE ? (
						<>
							<dd className="results-value">
								{t("results.tile.speed.value", {
									seconds: f.decimal(totals.recall.value / 1000),
								})}
							</dd>
							<dd className="results-sub">
								{t("results.tile.speed.sub", { n: f.number(totals.recall.n) })}
							</dd>
						</>
					) : (
						<dd className="results-sub results-thin">{thin(totals.recall?.n ?? 0)}</dd>
					)}
				</div>
				<div className="results-tile">
					<dt>{t("results.cards.days")}</dt>
					<dd className="results-value">{f.number(totals.days)}</dd>
					<dd className="results-sub">{t("results.tile.days.sub")}</dd>
				</div>
			</dl>

			<section className="results-section" aria-labelledby="results-cards-trend">
				<h2 id="results-cards-trend">{t("results.cards.trendTitle")}</h2>
				<p className="results-note">
					{t("results.cards.trendNote", { min: MIN_DAY_POINT })}
				</p>
				<SeriesChart
					start={view.start}
					end={today}
					top={1}
					points={view.points.map((d) => ({
						day: d.day,
						value: d.score,
						title: t("results.cards.trendPoint", {
							date: f.date(d.day),
							value: f.percent(d.score),
							n: f.number(d.reviews),
						}),
					}))}
					tickLabel={(value) => `${f.percent(value)}%`}
					alt={t("results.cards.trendAlt", {
						from: f.date(view.start),
						to: f.date(today),
						count: view.points.length,
					})}
					empty={t("results.cards.trendNone", { min: MIN_DAY_POINT })}
					caption={t("results.cards.trendTitle")}
					columns={[
						t("results.table.day"),
						t("results.cards.reviews"),
						t("results.cards.score"),
					]}
					rows={view.days.map((d) => [
						f.date(d.day),
						f.number(d.reviews),
						d.reviews >= MIN_DAY_POINT
							? `${f.percent(d.score)}%`
							: t("results.table.fewer", { min: MIN_DAY_POINT }),
					])}
				/>
			</section>

			<section className="results-section" aria-labelledby="results-cards-hard">
				<h2 id="results-cards-hard">{t("results.cards.hardTitle")}</h2>
				<p className="results-note">
					{t("results.cards.hardNote", { min: CARD_MIN_REVIEWS })}
				</p>
				{view.hard.length === 0 ? (
					<p className="results-empty">
						{t("results.cards.hardNone", { min: CARD_MIN_REVIEWS })}
					</p>
				) : (
					<ul className="results-hard">
						{view.hard.map((card) => (
							<li key={card.cardId}>
								<span className="results-hard-front" lang="ja">
									{card.front}
								</span>
								<span>
									{t("results.cards.hardDetail", {
										score: f.percent(card.score),
										n: f.number(card.reviews),
									})}
								</span>
							</li>
						))}
					</ul>
				)}
			</section>
		</>
	);
}
