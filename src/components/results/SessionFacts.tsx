import { useLanguage } from "@/i18n/LanguageProvider";
import type { SessionStats } from "@/lib/storage/learningStore";
import { useFormat } from "./format";
import { ResultTile } from "./ResultTile";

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
						<ResultTile
							label={t("results.sessions.typical")}
							value={f.duration(stats.activeMs / stats.count)}
							sub={t("results.sessions.average", { n: f.number(stats.count) })}
						/>
						<ResultTile
							label={t("results.sessions.perSession")}
							value={f.number(Math.round(stats.answered / stats.count))}
							sub={t("results.sessions.average", { n: f.number(stats.count) })}
						/>
					</>
				)}
				<ResultTile
					label={t("results.sessions.longest")}
					value={f.duration(stats.longestMs)}
					sub={t("results.sessions.longestSub")}
				/>
				<ResultTile
					label={t("results.sessions.streak")}
					value={f.number(stats.bestStreak)}
					sub={t("results.sessions.streakSub")}
				/>
			</dl>
			{!enough && (
				<p className="results-note">
					{t("results.sessions.thin", { needed: MIN_SESSIONS, n: f.number(stats.count) })}
				</p>
			)}
		</>
	);
}
