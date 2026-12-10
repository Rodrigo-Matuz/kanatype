import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { ChallengeResult } from "@/lib/storage/challengeLog";
import type { TypingMetrics } from "@/lib/textTyping/typing";
import { formatDuration } from "./TypingRun";

/** Whether the run was written to the history: yes, not asked to (history off), failed, or nothing to write. */
export type SaveState = "saved" | "off" | "failed" | "none";

type Props = {
	metrics: TypingMetrics;
	saved: SaveState;
	/** Earlier runs of this text, newest first (without the one just finished). */
	earlier: readonly ChallengeResult[];
	hasNext: boolean;
	onAgain: () => void;
	onNext: () => void;
	onBack: () => void;
};

const percent = (value: number | null) => (value === null ? null : Math.round(value * 1000) / 10);

/** What the run measured, plainly, with how each number is worked out. */
export default function ResultView({
	metrics,
	saved,
	earlier,
	hasNext,
	onAgain,
	onNext,
	onBack,
}: Props) {
	const { language, t } = useLanguage();
	const number = (value: number | null, digits = 1) =>
		value === null
			? t("text.result.none")
			: new Intl.NumberFormat(language, { maximumFractionDigits: digits }).format(value);
	const accuracy = percent(metrics.accuracy);
	const date = (at: number) =>
		new Intl.DateTimeFormat(language, { dateStyle: "medium" }).format(new Date(at));

	const cells: { label: string; value: string }[] = [
		{ label: t("text.result.cpm"), value: number(metrics.cpm) },
		...(metrics.wpm5 !== null
			? [{ label: t("text.result.wpm"), value: number(metrics.wpm5) }]
			: []),
		{
			label: t("text.result.accuracy"),
			value: accuracy === null ? t("text.result.none") : `${number(accuracy)}%`,
		},
		{ label: t("text.result.time"), value: formatDuration(metrics.activeMs) },
		{ label: t("text.result.correct"), value: number(metrics.correct, 0) },
		{ label: t("text.result.incorrect"), value: number(metrics.incorrect, 0) },
		{ label: t("text.result.corrected"), value: number(metrics.corrected, 0) },
		{ label: t("text.result.deleted"), value: number(metrics.deleted, 0) },
	];

	return (
		<section className="text-section text-result" aria-labelledby="text-result-title">
			<h2 id="text-result-title">
				{t(metrics.completed ? "text.result.titleDone" : "text.result.titleStopped")}
			</h2>
			<dl className="text-stats">
				{cells.map((cell) => (
					<div key={cell.label}>
						<dt>{cell.label}</dt>
						<dd>{cell.value}</dd>
					</div>
				))}
			</dl>
			{metrics.idleMs > 0 && (
				<p className="text-hint">
					{t("text.result.paused", { time: formatDuration(metrics.idleMs) })}
				</p>
			)}

			<h3>{t("text.result.missed")}</h3>
			{metrics.errorGraphemes.length === 0 ? (
				<p className="text-hint">{t("text.result.missedNone")}</p>
			) : (
				<ul className="text-missed">
					{metrics.errorGraphemes.slice(0, 10).map((entry) => (
						<li key={entry.grapheme}>
							<span className="text-missed-char">
								{entry.grapheme === " "
									? "␣"
									: entry.grapheme === "\n"
										? "↵"
										: entry.grapheme}
							</span>
							<span>×{entry.count}</span>
						</li>
					))}
				</ul>
			)}

			<output className="text-hint">
				{saved === "saved" && t("text.result.saved")}
				{saved === "failed" && t("text.result.saveFailed")}
				{saved === "off" && (
					<>
						{t("text.result.notSaved")}{" "}
						<Link to="/settings">{t("text.result.turnOn")}</Link>
					</>
				)}
			</output>

			{earlier.length > 0 && (
				<>
					<h3>{t("text.result.history")}</h3>
					<ol className="text-history" aria-label={t("text.result.historyHeader")}>
						{earlier.slice(0, 8).map((run) => (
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
				</>
			)}

			<div className="text-actions">
				<Button type="button" variant="default" onClick={onAgain}>
					{t("text.result.again")}
				</Button>
				{hasNext && (
					<Button type="button" variant="outline" onClick={onNext}>
						{t("text.result.next")}
					</Button>
				)}
				<Button type="button" variant="outline" onClick={onBack}>
					{t("text.result.back")}
				</Button>
			</div>

			<details className="text-how">
				<summary>{t("text.result.how")}</summary>
				<p>{t("text.result.howCpm")}</p>
				{metrics.wpm5 !== null && <p>{t("text.result.howWpm")}</p>}
				<p>{t("text.result.howAccuracy")}</p>
				<p>{t("text.result.howTime")}</p>
			</details>
		</section>
	);
}
