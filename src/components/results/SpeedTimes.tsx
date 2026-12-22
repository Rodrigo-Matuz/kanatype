import { useState } from "react";
import { Disclosure } from "@/components/ui/disclosure";
import { useLanguage } from "@/i18n/LanguageProvider";
import { localProgressStore } from "@/lib/adaptive/storage";
import { type SpeedRow, speedTimes } from "@/lib/results/speedTimes";

/** How many of the slowest show before the rest is opened. */
const SHOWN = 10;

/**
 * The average answer time of everything answered with speed tracking on, slowest first, one table
 * for each kind of question. It comes from the practice progress, not from the history, so it
 * needs no recording and has no time window. Nothing is shown until there is a time.
 */
export default function SpeedTimes() {
	const { t, language } = useLanguage();
	const [groups] = useState(() => speedTimes(localProgressStore().load()));
	if (groups.length === 0) return null;

	const seconds = (ms: number) =>
		t("results.speed.seconds", {
			seconds: (ms / 1000).toLocaleString(language, { maximumFractionDigits: 1 }),
		});
	const table = (rows: SpeedRow[]) => (
		<table>
			<thead>
				<tr>
					<th scope="col">{t("results.speed.character")}</th>
					<th scope="col">{t("results.speed.time")}</th>
					<th scope="col">{t("results.speed.answers")}</th>
				</tr>
			</thead>
			<tbody>
				{rows.map((row) => (
					<tr key={row.key}>
						<th scope="row" lang="ja">
							{row.label}
						</th>
						<td>{seconds(row.avgMs)}</td>
						<td>{row.count}</td>
					</tr>
				))}
			</tbody>
		</table>
	);

	return (
		<section className="results-section speed-times" aria-labelledby="speed-times-title">
			<h2 id="speed-times-title">{t("results.speed.title")}</h2>
			<p className="text-hint">{t("results.speed.intro")}</p>
			{groups.map(({ kind, rows }) => (
				<div key={kind} className="speed-times-group" data-kind={kind}>
					<h3>{t(`results.speed.kind.${kind}`)}</h3>
					{table(rows.slice(0, SHOWN))}
					{rows.length > SHOWN && (
						<Disclosure title={t("results.speed.more", { count: rows.length })}>
							{table(rows.slice(SHOWN))}
						</Disclosure>
					)}
				</div>
			))}
		</section>
	);
}
