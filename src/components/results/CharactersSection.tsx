import { type CSSProperties, Fragment, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	type CharacterReport,
	type CharacterStat,
	glyphsOf,
	LIST_SIZE,
	MIN_LIST,
	MIN_SAMPLE,
} from "@/lib/results/stats";
import { useFormat } from "./format";

const FIRST_TILES = 120;

/** A kana pair or a single glyph; each glyph is its own box so a wide pair wraps instead of spilling. */
function Glyphs({ promptKey }: { promptKey: string }) {
	return glyphsOf(promptKey).map((glyph, index) => (
		<Fragment key={glyph}>
			{index > 0 && " "}
			<span className="results-glyph-part">{glyph}</span>
		</Fragment>
	));
}

/**
 * One character row in the results list: its glyphs and, when its accuracy is known, the
 * percentage, the number of answers and the confidence range.
 */
function Entry({ stat }: { stat: CharacterStat }) {
	const { t } = useLanguage();
	const f = useFormat();
	const accuracy = stat.accuracy;
	return (
		<li>
			<span className="results-glyph" lang="ja">
				{glyphsOf(stat.promptKey).join(" ")}
			</span>
			{accuracy.state === "ok" && (
				<span>
					{t("results.bar.detail", {
						percent: f.percent(accuracy.value),
						n: f.number(accuracy.n),
					})}
					<small>
						{" "}
						({f.percent(accuracy.low)}–{f.percent(accuracy.high)}%)
					</small>
				</span>
			)}
		</li>
	);
}

/** Hardest and easiest characters, then every character in the window as a grid of tiles. */
export default function CharactersSection({
	report,
	baselines,
	allTime,
}: {
	report: CharacterReport;
	baselines: number;
	allTime: boolean;
}) {
	const { t } = useLanguage();
	const f = useFormat();
	const [showAll, setShowAll] = useState(false);
	const tiles = showAll ? report.all : report.all.slice(0, FIRST_TILES);
	const listsReady = report.hardest.length >= MIN_LIST;
	return (
		<>
			<p className="results-note">{t("results.chars.note", { min: MIN_SAMPLE })}</p>
			{listsReady ? (
				<div className="results-lists">
					<div>
						<h3>{t("results.chars.hardest")}</h3>
						<ol className="results-ranking">
							{report.hardest.map((stat) => (
								<Entry key={stat.promptKey} stat={stat} />
							))}
						</ol>
					</div>
					<div>
						<h3>{t("results.chars.easiest")}</h3>
						<ol className="results-ranking">
							{report.easiest.map((stat) => (
								<Entry key={stat.promptKey} stat={stat} />
							))}
						</ol>
					</div>
				</div>
			) : (
				<p className="results-empty">
					{t("results.chars.listThin", {
						min: MIN_SAMPLE,
						n: report.rankedCount,
						needed: MIN_LIST * 2,
						size: LIST_SIZE,
					})}
				</p>
			)}
			<h3>{t("results.chars.all")}</h3>
			<p className="results-note">{t("results.chars.grid")}</p>
			<ul className="results-chars">
				{tiles.map((stat) => {
					const accuracy = stat.accuracy;
					const glyphs = glyphsOf(stat.promptKey).join(" ");
					const miss = accuracy.state === "ok" ? 1 - accuracy.value : 0;
					return (
						<li
							key={stat.promptKey}
							className="results-char"
							data-ranked={stat.ranked}
							style={{ "--miss": `${Math.round(miss * 45)}%` } as CSSProperties}
							title={
								accuracy.state === "ok"
									? t("results.chars.tile", {
											glyph: glyphs,
											percent: f.percent(accuracy.value),
											n: f.number(accuracy.n),
										})
									: t("results.chars.tileThin", {
											glyph: glyphs,
											n: f.number(accuracy.n),
										})
							}
						>
							<span className="results-glyph" lang="ja">
								<Glyphs promptKey={stat.promptKey} />
							</span>
							<span className="results-char-value">
								{accuracy.state === "ok" ? `${f.percent(accuracy.value)}%` : "–"}
							</span>
							<span className="results-char-count">
								{f.number(stat.totals.answered)}×
							</span>
						</li>
					);
				})}
			</ul>
			{!showAll && report.all.length > FIRST_TILES && (
				<Button type="button" variant="outline" size="sm" onClick={() => setShowAll(true)}>
					{t("results.chars.showAll", { n: f.number(report.all.length) })}
				</Button>
			)}
			{allTime && <p className="results-note">{t("results.chars.limit")}</p>}
			{baselines > 0 && (
				<p className="results-note">
					{t("results.chars.baselines", { n: f.number(baselines) })}
				</p>
			)}
		</>
	);
}
