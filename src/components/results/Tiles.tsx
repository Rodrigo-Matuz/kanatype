import { useLanguage } from "@/i18n/LanguageProvider";
import { type Accuracy, accuracyOf, type Speed, speedOf, type streaks } from "@/lib/results/stats";
import type { UsageTotals } from "@/lib/storage/learningStore";
import { useFormat } from "./format";

type Props = {
	totals: UsageTotals;
	sessions: number;
	daysPractised: number;
	/** The current and longest streak, or null while the streak is switched off. */
	streak: ReturnType<typeof streaks> | null;
};

/** The headline numbers for the time window. A figure from too few answers says so instead. */
export default function Tiles({ totals, sessions, daysPractised, streak }: Props) {
	const { t } = useLanguage();
	const f = useFormat();
	const accuracy: Accuracy = accuracyOf(totals);
	const speed: Speed = speedOf(totals);
	const thin = (n: number, needed: number) => t("results.thin", { n, needed });
	return (
		<dl className="results-tiles">
			<div className="results-tile">
				<dt>{t("results.tile.time")}</dt>
				<dd className="results-value">{f.duration(totals.activeMs)}</dd>
				<dd className="results-sub">
					{t("results.tile.time.sub", { count: f.number(sessions) })}
				</dd>
			</div>
			<div className="results-tile">
				<dt>{t("results.tile.answers")}</dt>
				<dd className="results-value">{f.number(totals.answered)}</dd>
				<dd className="results-sub">
					{t("results.tile.answers.sub", {
						skipped: f.number(totals.skipped),
						hinted: f.number(totals.hinted),
					})}
				</dd>
			</div>
			<div className="results-tile">
				<dt>{t("results.tile.accuracy")}</dt>
				{accuracy.state === "ok" ? (
					<>
						<dd className="results-value">{f.percent(accuracy.value)}%</dd>
						<dd className="results-sub">
							{t("results.tile.accuracy.sub", {
								low: f.percent(accuracy.low),
								high: f.percent(accuracy.high),
							})}
						</dd>
					</>
				) : (
					<dd className="results-sub results-thin">
						{thin(accuracy.n, accuracy.needed)}
					</dd>
				)}
			</div>
			<div className="results-tile">
				<dt>{t("results.tile.speed")}</dt>
				{speed.state === "ok" ? (
					<>
						<dd className="results-value">
							{t("results.tile.speed.value", { seconds: f.decimal(speed.ms / 1000) })}
						</dd>
						<dd className="results-sub">
							{t("results.tile.speed.sub", { n: f.number(speed.n) })}
						</dd>
					</>
				) : (
					<dd className="results-sub results-thin">{thin(speed.n, speed.needed)}</dd>
				)}
			</div>
			<div className="results-tile">
				<dt>{t("results.tile.days")}</dt>
				<dd className="results-value">{f.number(daysPractised)}</dd>
				<dd className="results-sub">{t("results.tile.days.sub")}</dd>
			</div>
			{streak && (
				<div className="results-tile">
					<dt>{t("results.tile.streak")}</dt>
					<dd className="results-value">{f.number(streak.current)}</dd>
					<dd className="results-sub">
						{t("results.tile.streak.sub", { longest: f.number(streak.longest) })}
					</dd>
				</div>
			)}
		</dl>
	);
}
