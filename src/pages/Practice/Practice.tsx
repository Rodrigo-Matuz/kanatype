import { Grid2x2, Grid3x3, Keyboard, LayoutGrid } from "lucide-react";
import { useEffect, useRef } from "react";
import CardTextSize from "@/components/cards/CardTextSize";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import ChoiceAnswer from "@/components/practice/ChoiceAnswer";
import Display from "@/components/practice/Display";
import FooterTips from "@/components/practice/FooterTips";
import Input from "@/components/practice/Input";
import { SettingSwitch } from "@/components/settings/parts";
import { SegmentedControl } from "@/components/ui/segmented";
import { Toast, useToast } from "@/components/ui/toast";
import { getPracticePool } from "@/data/practice-pool";
import type { PracticeSession } from "@/hooks/practice/usePracticeSession";
import { useKeyboardArea } from "@/hooks/ui/useKeyboardArea";
import { useMediaQuery } from "@/hooks/ui/useMediaQuery";
import { useLanguage } from "@/i18n/LanguageProvider";
import { practiceScale } from "@/lib/cards/textSize";
import { practiceTextSize, usePreference } from "@/lib/core/preferences";
import type { JLPTLevel } from "@/lib/jlpt/filter";
import { KANJI_ANSWERS, type KanjiAnswer } from "@/lib/jlpt/readings";
import { LANDSCAPE_QUERY, TWO_COLUMN_QUERY } from "@/lib/layout/layout";
import { touchFirst } from "@/lib/platform/platform";

const jlptLevels: readonly JLPTLevel[] = [5, 4, 3, 2, 1];

/**
 * The practice page, drawn from a session owned by the app so it continues while other pages are
 * open. Wide screens put the prompt and the answer side by side; narrow ones stack them. With a
 * phone held sideways and its keyboard open, the page shrinks to the visible area.
 */
export default function PracticePage({ session }: { session: PracticeSession }) {
	const { language, t } = useLanguage();
	const kanjiKind = session.answerSettings.kanji;
	// Meanings need a translation; readings do not, so then every kanji of the level counts.
	const kanjiCount = getPracticePool(
		["kanji"],
		session.selection,
		kanjiKind === "meaning" ? language : "en",
	).length;
	const englishCount =
		language !== "en" ? getPracticePool(["kanji"], session.selection, "en").length : kanjiCount;

	const wide = useMediaQuery(TWO_COLUMN_QUERY);
	const [textSize, setTextSize] = usePreference(practiceTextSize);
	const { toast, show } = useToast(6000);
	// Only an absence noticed while this page is open is announced.
	const awaySeen = useRef(session.awayCount);
	useEffect(() => {
		if (session.awayCount === awaySeen.current) return;
		awaySeen.current = session.awayCount;
		show(t("practice.speed.away"), "error");
	}, [session.awayCount, show, t]);
	// A phone held sideways with its keyboard up has about 130 px of page left: the page then takes
	// exactly the visible part and keeps only the prompt, the answer and its buttons.
	const sideways = useMediaQuery(LANDSCAPE_QUERY);
	const keyboard = useKeyboardArea(touchFirst() && sideways && session.format === "type");

	const controls = (
		<>
			{session.scripts.includes("kanji") && (
				<section className="level-controls" aria-label={t("practice.settings.label")}>
					<SegmentedControl
						className="settings-control level-control"
						legend={t("practice.settings.level")}
						value={session.selection.level}
						onChange={(level) =>
							session.chooseSelection({ ...session.selection, level })
						}
						options={jlptLevels.map((level) => ({
							value: level,
							label: `N${level}`,
						}))}
					/>
					<SegmentedControl
						className="settings-control"
						legend={t("practice.settings.coverage")}
						value={session.selection.scope}
						onChange={(scope) =>
							session.chooseSelection({ ...session.selection, scope })
						}
						options={[
							{
								value: "through",
								label: t("practice.coverage.through", {
									level: session.selection.level,
								}),
							},
							{
								value: "exact",
								label: t("practice.coverage.exact", {
									level: session.selection.level,
								}),
							},
						]}
					/>
					<p>
						{t("practice.count", {
							count: kanjiCount,
							description: t(
								kanjiKind === "meaning"
									? "practice.count.meanings"
									: "practice.count.readings",
							),
						})}
					</p>
					{kanjiKind === "meaning" && kanjiCount < englishCount && (
						<p>
							{t("practice.count.partial", {
								count: kanjiCount,
								total: englishCount,
							})}
						</p>
					)}
				</section>
			)}
			{session.scripts.includes("hiragana") && session.scripts.includes("katakana") && (
				<section className="kana-mode-controls" aria-label={t("practice.kanaMode.label")}>
					<SegmentedControl
						legend={t("practice.kanaMode.label")}
						value={session.kanaMode}
						onChange={session.chooseKanaMode}
						options={[
							{
								value: "mixed",
								label: t("practice.kanaMode.mixed"),
								ariaLabel: t("practice.kanaMode.mixedLabel"),
							},
							{
								value: "paired",
								label: t("practice.kanaMode.paired"),
								ariaLabel: t("practice.kanaMode.pairedLabel"),
							},
						]}
					/>
					{session.speedAvailable && (
						<div className="speed-track">
							<span id="speed-track-title">{t("practice.speed.label")}</span>
							<SettingSwitch
								checked={session.speedTracking}
								onChange={session.setSpeedTracking}
								titleId="speed-track-title"
								descriptionId="speed-track-text"
							/>
							<p id="speed-track-text" className="speed-track-text">
								{t("practice.speed.description")}
							</p>
						</div>
					)}
				</section>
			)}
			<section className="answer-mode-controls" aria-label={t("practice.answerMode.label")}>
				<SegmentedControl
					legend={t("practice.answerMode.label")}
					value={session.answerSettings.style}
					onChange={(style) =>
						session.chooseAnswerSettings({ ...session.answerSettings, style })
					}
					options={[
						{
							value: "type",
							label: (
								<>
									<Keyboard aria-hidden="true" size={16} />
									{t("practice.answerMode.type")}
								</>
							),
						},
						{
							value: "choice",
							label: (
								<>
									<LayoutGrid aria-hidden="true" size={16} />
									{t("practice.answerMode.choice")}
								</>
							),
						},
					]}
				/>
				{session.answerSettings.style === "choice" && (
					<SegmentedControl
						legend={t("practice.choiceGrid.label")}
						value={session.answerSettings.choices}
						onChange={(choices) =>
							session.chooseAnswerSettings({ ...session.answerSettings, choices })
						}
						options={[
							{
								value: 4,
								ariaLabel: t("practice.choiceGrid.four"),
								label: (
									<>
										<Grid2x2 aria-hidden="true" size={16} />
										2×2
									</>
								),
							},
							{
								value: 9,
								ariaLabel: t("practice.choiceGrid.nine"),
								label: (
									<>
										<Grid3x3 aria-hidden="true" size={16} />
										3×3
									</>
								),
							},
						]}
					/>
				)}
				{session.scripts.includes("kanji") && (
					<div className="kanji-answer-control">
						<label htmlFor="kanji-answer">{t("practice.kanjiAnswer.label")}</label>
						<select
							id="kanji-answer"
							className="setting-select"
							value={kanjiKind}
							onChange={(event) =>
								session.chooseAnswerSettings({
									...session.answerSettings,
									kanji: event.target.value as KanjiAnswer,
								})
							}
						>
							{KANJI_ANSWERS.map((kind) => (
								<option key={kind} value={kind}>
									{t(`practice.kanjiAnswer.${kind}`)}
								</option>
							))}
						</select>
					</div>
				)}
			</section>
		</>
	);
	const promptTop = (
		<div className="practice-card-top">
			<span>{t(`app.scripts.${session.item.type}`).toUpperCase()}</span>
			<span>
				{t(
					session.answerSettings.style === "choice"
						? "practice.card.taglineChoice"
						: "practice.card.tagline",
				)}
			</span>
			<CardTextSize size={textSize} onChange={setTextSize} names="practice.size" />
		</div>
	);
	const answer = (
		<>
			{session.answerSettings.style === "choice" ? (
				<ChoiceAnswer
					key={`${session.questionKey}-${session.answerSettings.choices}`}
					kanji={kanjiKind}
					currentItem={session.item}
					pool={session.pool}
					count={session.answerSettings.choices}
					progress={session.progress()}
					onCorrect={session.onCorrect}
					onSkip={session.onSkip}
					onWrong={session.onWrong}
				/>
			) : (
				<Input
					kanji={kanjiKind}
					questionKey={session.questionKey}
					currentItem={session.item}
					onCorrect={session.onCorrect}
					onSkip={session.onSkip}
					onWrong={session.onWrong}
					onHint={session.onHint}
				/>
			)}
		</>
	);
	const stats = (
		<section className="practice-stats" aria-label={t("practice.progress.label")}>
			<span>{t("practice.progress.answered", { count: session.completed })}</span>
			<span>{t("practice.progress.streak", { count: session.streak })}</span>
		</section>
	);

	return (
		<div className="app-shell">
			<Header
				mode="practice"
				activeScripts={session.scripts}
				onToggle={session.toggleScript}
				onSelectAll={session.selectAllScripts}
			/>
			<PageMain
				className="practice-main"
				data-layout={wide ? "wide" : "narrow"}
				data-keyboard={keyboard ? "" : undefined}
				// With the keyboard open the prompt fills what is left; the chosen size waits.
				style={
					keyboard
						? ({
								"--vv-top": `${keyboard.top}px`,
								"--vv-h": `${keyboard.height}px`,
							} as React.CSSProperties)
						: ({ "--practice-scale": practiceScale(textSize) } as React.CSSProperties)
				}
			>
				<div className="practice-intro">
					<p className="eyebrow">{t("practice.eyebrow")}</p>
					<Headline>{t("practice.title")}</Headline>
				</div>
				{wide ? (
					// Two slots side by side: the prompt, and everything about answering it.
					<div className="practice-frame" data-format={session.format}>
						<section
							className="practice-card prompt-slot"
							aria-label={t("practice.prompt.label")}
						>
							{promptTop}
							<Display item={session.item} kanji={kanjiKind} />
						</section>
						<section className="practice-card response-slot">
							<div className="practice-controls">{controls}</div>
							{answer}
							{stats}
						</section>
					</div>
				) : (
					<>
						{controls}
						<div className="practice-card">
							{promptTop}
							<Display item={session.item} kanji={kanjiKind} />
							{answer}
						</div>
						{stats}
					</>
				)}
			</PageMain>
			<ScrollToTop />
			<FooterTips />
			<Toast toast={toast} />
		</div>
	);
}
