import { CountUp } from "@/components/motion/CountUp";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Accuracy, accuracyOf, type Speed, speedOf, type streaks } from "@/lib/results/stats";
import type { UsageTotals } from "@/lib/storage/learningStore";
import { useFormat } from "./format";
import { ResultTile } from "./ResultTile";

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
			<ResultTile
				label={t("results.tile.time")}
				value={f.duration(totals.activeMs)}
				sub={t("results.tile.time.sub", { count: f.number(sessions) })}
			/>
			<ResultTile
				label={t("results.tile.answers")}
				value={<CountUp value={totals.answered} format={(n) => f.number(Math.round(n))} />}
				sub={t("results.tile.answers.sub", {
					skipped: f.number(totals.skipped),
					hinted: f.number(totals.hinted),
				})}
			/>
			<ResultTile
				label={t("results.tile.accuracy")}
				{...(accuracy.state === "ok"
					? {
							value: (
								<>
									<CountUp
										value={accuracy.value}
										format={(ratio) => f.percent(ratio)}
									/>
									%
								</>
							),
							sub: t("results.tile.accuracy.sub", {
								low: f.percent(accuracy.low),
								high: f.percent(accuracy.high),
							}),
						}
					: { thin: thin(accuracy.n, accuracy.needed) })}
			/>
			<ResultTile
				label={t("results.tile.speed")}
				{...(speed.state === "ok"
					? {
							value: t("results.tile.speed.value", {
								seconds: f.decimal(speed.ms / 1000),
							}),
							sub: t("results.tile.speed.sub", { n: f.number(speed.n) }),
						}
					: { thin: thin(speed.n, speed.needed) })}
			/>
			<ResultTile
				label={t("results.tile.days")}
				value={f.number(daysPractised)}
				sub={t("results.tile.days.sub")}
			/>
			{streak && (
				<ResultTile
					label={t("results.tile.streak")}
					value={f.number(streak.current)}
					sub={t("results.tile.streak.sub", { longest: f.number(streak.longest) })}
				/>
			)}
		</dl>
	);
}
