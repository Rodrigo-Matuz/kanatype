import { useLanguage } from "@/i18n/LanguageProvider";
import type { SessionStats } from "@/lib/storage/learningStore";
import { useFormat } from "./format";

/** Averages over sessions need at least this many sessions. */
export const MIN_SESSIONS = 3;

/** How long and how steady the practice sessions in the window were. */
export default function SessionFacts({ stats }: { stats: SessionStats }) {
	const { t } = useLanguage();
	const f = useFormat();
	const enough = stats.count >= MIN_SESSIONS;
	return (
		<>
			<dl className="results-tiles">
				{enough && (
					<>
						<div className="results-tile">
							<dt>{t("results.sessions.typical")}</dt>
							<dd className="results-value">
								{f.duration(stats.activeMs / stats.count)}
							</dd>
							<dd className="results-sub">
								{t("results.sessions.average", { n: f.number(stats.count) })}
							</dd>
						</div>
						<div className="results-tile">
							<dt>{t("results.sessions.perSession")}</dt>
							<dd className="results-value">
								{f.number(Math.round(stats.answered / stats.count))}
							</dd>
							<dd className="results-sub">
								{t("results.sessions.average", { n: f.number(stats.count) })}
							</dd>
						</div>
					</>
				)}
				<div className="results-tile">
					<dt>{t("results.sessions.longest")}</dt>
					<dd className="results-value">{f.duration(stats.longestMs)}</dd>
					<dd className="results-sub">{t("results.sessions.longestSub")}</dd>
				</div>
				<div className="results-tile">
					<dt>{t("results.sessions.streak")}</dt>
					<dd className="results-value">{f.number(stats.bestStreak)}</dd>
					<dd className="results-sub">{t("results.sessions.streakSub")}</dd>
				</div>
			</dl>
			{!enough && (
				<p className="results-note">
					{t("results.sessions.thin", { needed: MIN_SESSIONS, n: f.number(stats.count) })}
				</p>
			)}
		</>
	);
}
