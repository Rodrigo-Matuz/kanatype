import { useLanguage } from "@/i18n/LanguageProvider";
import type { ChallengeResult } from "@/lib/storage/challengeLog";

/** A 0-1 ratio as a percentage with one decimal, or null when there is none. */
const percent = (value: number | null) => (value === null ? null : Math.round(value * 1000) / 10);

/** Earlier runs of one text, newest first: date, characters per minute, accuracy at first try. */
export default function RunsList({
	runs,
	limit = 8,
}: {
	runs: readonly ChallengeResult[];
	limit?: number;
}) {
	const { language, t } = useLanguage();
	const number = (value: number | null) =>
		value === null
			? t("text.result.none")
			: new Intl.NumberFormat(language, { maximumFractionDigits: 1 }).format(value);
	const date = (at: number) =>
		new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(new Date(at));
	return (
		<ol className="text-history" aria-label={t("text.result.historyHeader")}>
			{runs.slice(0, limit).map((run) => (
				<li key={run.id}>
					<span>{date(run.at)}</span>
					<span>{number(run.cpm)}</span>
					<span>
						{run.accuracy === null
							? t("text.result.none")
							: `${number(percent(run.accuracy))}%`}
					</span>
				</li>
			))}
		</ol>
	);
}
