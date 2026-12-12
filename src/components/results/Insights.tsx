import { useLanguage } from "@/i18n/LanguageProvider";
import type { Insight } from "@/lib/results/insights";
import { glyphsOf } from "@/lib/results/stats";
import { useFormat } from "./format";

/** The remarks the data supports, each worded from its own numbers. */
export default function Insights({ items }: { items: readonly Insight[] }) {
	const { t } = useLanguage();
	const f = useFormat();
	if (items.length === 0) return <p className="results-empty">{t("results.insights.none")}</p>;
	const text = (item: Insight): string => {
		switch (item.kind) {
			case "confusion":
				return t("results.insight.confusion", {
					glyph: glyphsOf(item.promptKey).join(" "),
					answer: item.answer,
					count: f.number(item.count),
				});
			case "row":
				return t("results.insight.row", {
					row: item.row,
					rowAccuracy: f.percent(item.rowAccuracy),
					restAccuracy: f.percent(item.restAccuracy),
				});
			case "improved":
				return t("results.insight.improved", {
					glyph: glyphsOf(item.promptKey).join(" "),
					before: f.percent(item.before),
					after: f.percent(item.after),
				});
			case "accuracy":
				return t(
					item.direction === "up"
						? "results.insight.accuracyUp"
						: "results.insight.accuracyDown",
					{
						before: f.percent(item.before),
						after: f.percent(item.after),
					},
				);
			case "typingSpeed":
				return t(
					item.direction === "faster"
						? "results.insight.typingFaster"
						: "results.insight.typingSlower",
					{ before: f.decimal(item.before), after: f.decimal(item.after) },
				);
			case "typingAccuracy":
				return t(
					item.direction === "up"
						? "results.insight.typingAccuracyUp"
						: "results.insight.typingAccuracyDown",
					{ before: f.percent(item.before), after: f.percent(item.after) },
				);
			case "typingMiss":
				return t("results.insight.typingMiss", {
					grapheme: item.grapheme,
					runs: f.number(item.runs),
					of: f.number(item.of),
				});
			case "cardScore":
				return t(
					item.direction === "up" ? "results.insight.cardUp" : "results.insight.cardDown",
					{ before: f.percent(item.before), after: f.percent(item.after) },
				);
			case "cardImproved":
				return t("results.insight.cardImproved", {
					front: item.front,
					before: f.percent(item.before),
					after: f.percent(item.after),
				});
			case "cardSlipping":
				return t("results.insight.cardSlipping", {
					front: item.front,
					before: f.percent(item.before),
					after: f.percent(item.after),
				});
			case "speed":
				return t(
					item.direction === "faster"
						? "results.insight.speedFaster"
						: "results.insight.speedSlower",
					{
						before: f.decimal(item.beforeMs / 1000),
						after: f.decimal(item.afterMs / 1000),
					},
				);
		}
	};
	return (
		<ul className="results-insights">
			{items.map((item) => (
				<li key={JSON.stringify(item)}>{text(item)}</li>
			))}
		</ul>
	);
}
