import { useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import PlusBanner from "@/components/plus/PlusBanner";
import CardsTab from "@/components/results/CardsTab";
import Definitions from "@/components/results/Definitions";
import KanaTab from "@/components/results/KanaTab";
import OverviewTab from "@/components/results/OverviewTab";
import ResultsTabs from "@/components/results/ResultsTabs";
import SpeedTimes from "@/components/results/SpeedTimes";
import TextTab from "@/components/results/TextTab";
import { SegmentedControl } from "@/components/ui/segmented";
import { useResults } from "@/hooks/storage/useResults";
import { useLanguage } from "@/i18n/LanguageProvider";
import { showStreak, usePreference } from "@/lib/core/preferences";
import { WINDOWS, type Window } from "@/lib/results/stats";

const windowLabels = {
	7: "results.window.d7",
	30: "results.window.d30",
	90: "results.window.d90",
	all: "results.window.all",
} as const;

type TabId = "overview" | "kana" | "text" | "cards";

/**
 * The results page: shows why there is nothing to show (browser, recording off, loading,
 * unavailable, empty), or the overview, kana, text and cards tabs for the chosen time window.
 */
export default function ResultsPage() {
	const { t } = useLanguage();
	const [span, setSpan] = useState<Window>(30);
	const [tab, setTab] = useState<TabId>("overview");
	const [streakOn] = usePreference(showStreak);
	const state = useResults(span);
	const ready = state.state === "ready" ? state : null;
	const noData =
		ready !== null &&
		ready.data.days.length === 0 &&
		!ready.hasRuns &&
		ready.reviewTimes.length === 0;

	return (
		<div className="app-shell settings-shell">
			<PlusBanner />
			<Header mode="results" />
			<PageMain className="settings-main results-main">
				<div className="settings-intro">
					<p className="eyebrow">{t("results.eyebrow")}</p>
					<Headline>{t("results.title")}</Headline>
					<p>{t("results.intro")}</p>
				</div>

				{state.state === "unsupported" && (
					<p className="text-note">{t("results.state.browser")}</p>
				)}
				{(state.state === "off" || (ready && noData && !ready.recording)) && (
					<p className="text-note">
						{t("results.state.off")}{" "}
						<Link to="/settings">{t("results.state.settings")}</Link>
					</p>
				)}
				{state.state === "loading" && (
					<p className="text-hint">{t("results.state.loading")}</p>
				)}
				{state.state === "unavailable" && (
					<output className="text-hint">
						{t("results.state.unavailable")}{" "}
						<Link to="/settings/data">{t("settings.history.details")}</Link>
					</output>
				)}
				{ready && noData && ready.recording && (
					<p className="text-note">{t("results.state.empty")}</p>
				)}

				{ready && !noData && (
					<>
						<SegmentedControl
							className="settings-control results-window"
							legend={t("results.window.legend")}
							value={String(span)}
							onChange={(next) =>
								setSpan(next === "all" ? "all" : (Number(next) as Window))
							}
							options={WINDOWS.map((value) => ({
								value: String(value),
								label: t(windowLabels[value]),
							}))}
						/>
						{!ready.recording && (
							<p className="text-note">{t("results.state.paused")}</p>
						)}
						<ResultsTabs
							label={t("results.tab.label")}
							value={tab}
							onChange={setTab}
							tabs={[
								{ id: "overview", label: t("results.tab.overview") },
								{ id: "kana", label: t("results.tab.kana") },
								{ id: "text", label: t("results.tab.text") },
								{ id: "cards", label: t("results.tab.cards") },
							]}
						>
							{tab === "overview" && (
								<OverviewTab ready={ready} span={span} streakOn={streakOn} />
							)}
							{tab === "kana" && <KanaTab ready={ready} span={span} />}
							{tab === "text" && <TextTab ready={ready} span={span} />}
							{tab === "cards" && <CardsTab ready={ready} span={span} />}
						</ResultsTabs>
						<Definitions />
					</>
				)}
				{/* From the practice progress, so it shows even with history off. */}
				{(!ready || noData || tab === "kana") && <SpeedTimes />}
			</PageMain>
			<ScrollToTop />
		</div>
	);
}
