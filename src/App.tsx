import "@/App.css";

import { ExternalLink, Grid2x2, Grid3x3, Keyboard, LayoutGrid } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import ChoiceAnswer from "@/components/ChoiceAnswer";
import Display from "@/components/Display";
import Header from "@/components/Header";
import Input from "@/components/Input";
import { SegmentedControl } from "@/components/ui/segmented";
import { Toast, useToast } from "@/components/ui/toast";
import { getPracticePool, type PracticeSelection } from "@/data/practice-pool";
import { useProgress } from "@/hooks/useProgress";
import { useLanguage } from "@/i18n/LanguageProvider";
import { answerOwners } from "@/lib/adaptive/keys";
import type { AnswerFormat } from "@/lib/adaptive/model";
import { pickAdaptive } from "@/lib/adaptive/picker";
import { type AnswerSettings, parseAnswerSettings } from "@/lib/choices";
import type { JLPTLevel } from "@/lib/jlpt/filter";
import TablePage from "@/pages/Table";
import type { JapaneseItem, ScriptType } from "@/types";

const allScripts: ScriptType[] = ["hiragana", "katakana", "kanji"];
const jlptLevels: readonly JLPTLevel[] = [5, 4, 3, 2, 1];
const defaultSelection: PracticeSelection = { level: 5, scope: "through" };

function savedSelection(): PracticeSelection {
	try {
		const saved = JSON.parse(localStorage.getItem("kanatype-practice-selection") ?? "null");
		// Older versions also saved a `mode` (curated readings vs meanings); it is ignored.
		if (
			saved &&
			[1, 2, 3, 4, 5].includes(saved.level) &&
			["through", "exact"].includes(saved.scope)
		) {
			return { level: saved.level, scope: saved.scope };
		}
	} catch {
		/* Private mode or invalid saved value: use a safe default. */
	}
	return defaultSelection;
}

function savedAnswerSettings(): AnswerSettings {
	try {
		return parseAnswerSettings(
			JSON.parse(localStorage.getItem("kanatype-answer-settings") ?? "null"),
		);
	} catch {
		return parseAnswerSettings(null);
	}
}

export default function App() {
	const { language, t } = useLanguage();
	const navigate = useNavigate();
	const location = useLocation();
	const [activeScripts, setActiveScripts] = useState<ScriptType[]>(["hiragana"]);
	const [selection, setSelection] = useState<PracticeSelection>(savedSelection);
	const [answerSettings, setAnswerSettings] = useState<AnswerSettings>(savedAnswerSettings);
	const tracker = useProgress();
	const { toast, show: showToast } = useToast();
	/** Whether the prompt being shown came from the review/contrast path (kept in progress). */
	const reviewPick = useRef(false);
	const pickNext = useCallback(
		(pool: readonly JapaneseItem[], previous: JapaneseItem | null) => {
			const pick = pickAdaptive(pool, tracker.progress(), previous, Date.now());
			reviewPick.current = pick.review;
			return pick.item;
		},
		[tracker],
	);
	const [currentItem, setCurrentItem] = useState<JapaneseItem>(() =>
		pickNext(getPracticePool(["hiragana"], defaultSelection, language), null),
	);
	const [completed, setCompleted] = useState(0);
	const [streak, setStreak] = useState(0);
	const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const answerFormat: AnswerFormat =
		answerSettings.style === "type"
			? "type"
			: answerSettings.choices === 9
				? "choice-9"
				: "choice-4";
	useEffect(() => {
		tracker.begin(currentItem, reviewPick.current);
	}, [tracker, currentItem]);
	const previousLanguage = useRef(language);
	useEffect(() => {
		if (previousLanguage.current === language) return;
		previousLanguage.current = language;
		const credited = advanceTimer.current !== null;
		if (advanceTimer.current !== null) clearTimeout(advanceTimer.current);
		advanceTimer.current = null;
		setCurrentItem((previous) => {
			const pool = getPracticePool(activeScripts, selection, language);
			if (credited) return pickNext(pool, previous);
			return (
				pool.find(
					(item) =>
						item.type === previous.type &&
						(item.type === "kanji"
							? item.kanji === (previous as typeof item).kanji &&
								item.question === (previous as typeof item).question
							: item.kana === (previous as typeof item).kana),
				) ?? pickNext(pool, previous)
			);
		});
	}, [language, activeScripts, selection, pickNext]);
	useEffect(() => {
		document.title = t("app.title");
		const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
		if (description) description.content = t("practice.intro");
	}, [t]);

	useEffect(
		() => () => {
			if (advanceTimer.current !== null) clearTimeout(advanceTimer.current);
		},
		[],
	);
	useEffect(() => {
		try {
			localStorage.setItem("kanatype-practice-selection", JSON.stringify(selection));
		} catch {
			/* Storage may be disabled. */
		}
	}, [selection]);
	useEffect(() => {
		try {
			localStorage.setItem("kanatype-answer-settings", JSON.stringify(answerSettings));
		} catch {
			/* Storage may be disabled. */
		}
	}, [answerSettings]);
	useEffect(() => {
		if (location.pathname !== "/" && advanceTimer.current !== null) {
			clearTimeout(advanceTimer.current);
			advanceTimer.current = null;
			// The answer was credited already; don't offer it again on return.
			setCurrentItem((previous) =>
				pickNext(getPracticePool(activeScripts, selection, language), previous),
			);
		}
	}, [location.pathname, activeScripts, selection, language, pickNext]);

	function cancelAdvance() {
		if (advanceTimer.current !== null) clearTimeout(advanceTimer.current);
		advanceTimer.current = null;
	}

	function chooseScripts(scripts: ScriptType[]) {
		cancelAdvance();
		setActiveScripts(scripts);
		setCurrentItem((previous) =>
			pickNext(getPracticePool(scripts, selection, language), previous),
		);
	}

	function chooseSelection(next: PracticeSelection) {
		cancelAdvance();
		setSelection(next);
		setCurrentItem((previous) =>
			pickNext(getPracticePool(activeScripts, next, language), previous),
		);
	}

	function chooseAnswerSettings(next: AnswerSettings) {
		if (next.style === answerSettings.style && next.choices === answerSettings.choices) return;
		// A credited answer is waiting to advance: move on now rather than re-ask it.
		if (advanceTimer.current !== null) {
			cancelAdvance();
			advance();
		}
		setAnswerSettings(next);
	}

	function toggleScript(script: ScriptType) {
		if (activeScripts.includes(script)) {
			if (activeScripts.length > 1) {
				chooseScripts(activeScripts.filter((value) => value !== script));
			}
			return;
		}
		chooseScripts([...activeScripts, script]);
	}

	function advance() {
		setCurrentItem((previous) =>
			pickNext(getPracticePool(activeScripts, selection, language), previous),
		);
	}

	function handleCorrect() {
		if (advanceTimer.current !== null) return;
		tracker.end("correct", answerFormat);
		setCompleted((value) => value + 1);
		setStreak((value) => value + 1);
		// Credit the answer now; keep the current prompt briefly for visible feedback.
		advanceTimer.current = setTimeout(() => {
			advanceTimer.current = null;
			advance();
		}, 550);
	}

	function handleSkip() {
		tracker.end("skipped", answerFormat);
		setStreak(0);
		advance();
	}
	const practicePool = useMemo(
		() => getPracticePool(activeScripts, selection, language),
		[activeScripts, selection, language],
	);
	function handleWrong(answer: string) {
		setStreak(0);
		tracker.wrong(
			answer,
			answerFormat,
			answerOwners(answer, currentItem, practicePool, language),
		);
	}
	const questionKey = `${language}-${currentItem.type}-${currentItem.type === "kanji" ? currentItem.kanji : currentItem.kana}-${selection.level}-${selection.scope}`;
	const kanjiCount = getPracticePool(["kanji"], selection, language).length;
	const englishCount =
		language === "pt-BR" ? getPracticePool(["kanji"], selection, "en").length : kanjiCount;

	return (
		<Routes>
			<Route
				path="/"
				element={
					<div className="app-shell">
						<Header
							mode="practice"
							activeScripts={activeScripts}
							onToggle={toggleScript}
							onSelectAll={() => chooseScripts(allScripts)}
							onNavigate={() => navigate("/table")}
							onResetProgress={() => {
								tracker.reset();
								showToast(t("app.progress.done"));
							}}
						/>
						<main className="practice-main">
							<div className="practice-intro">
								<p className="eyebrow">{t("practice.eyebrow")}</p>
								<h1>{t("practice.title")}</h1>
								<p>{t("practice.intro")}</p>
							</div>
							{activeScripts.includes("kanji") && (
								<section
									className="level-controls"
									aria-label={t("practice.settings.label")}
								>
									<SegmentedControl
										className="settings-control level-control"
										legend={t("practice.settings.level")}
										value={selection.level}
										onChange={(level) =>
											chooseSelection({ ...selection, level })
										}
										options={jlptLevels.map((level) => ({
											value: level,
											label: `N${level}`,
										}))}
									/>
									<SegmentedControl
										className="settings-control"
										legend={t("practice.settings.coverage")}
										value={selection.scope}
										onChange={(scope) =>
											chooseSelection({ ...selection, scope })
										}
										options={[
											{
												value: "through",
												label: t("practice.coverage.through", {
													level: selection.level,
												}),
											},
											{
												value: "exact",
												label: t("practice.coverage.exact", {
													level: selection.level,
												}),
											},
										]}
									/>
									<p>
										{t("practice.count", {
											count: kanjiCount,
											description: t(
												language === "pt-BR"
													? "practice.count.meaningsPt"
													: "practice.count.meanings",
											),
										})}
									</p>
									{language === "pt-BR" && kanjiCount < englishCount && (
										<p>
											{t("practice.count.partial", {
												count: kanjiCount,
												total: englishCount,
											})}
										</p>
									)}
								</section>
							)}
							<section
								className="answer-mode-controls"
								aria-label={t("practice.answerMode.label")}
							>
								<SegmentedControl
									legend={t("practice.answerMode.label")}
									value={answerSettings.style}
									onChange={(style) =>
										chooseAnswerSettings({ ...answerSettings, style })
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
								{answerSettings.style === "choice" && (
									<SegmentedControl
										legend={t("practice.choiceGrid.label")}
										value={answerSettings.choices}
										onChange={(choices) =>
											chooseAnswerSettings({ ...answerSettings, choices })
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
							</section>
							<div className="practice-card">
								<div className="practice-card-top">
									<span>
										{t(`app.scripts.${currentItem.type}`).toUpperCase()}
									</span>
									<span>
										{t(
											answerSettings.style === "choice"
												? "practice.card.taglineChoice"
												: "practice.card.tagline",
										)}
									</span>
								</div>
								<Display item={currentItem} answerStyle={answerSettings.style} />
								{answerSettings.style === "choice" ? (
									<ChoiceAnswer
										key={`${questionKey}-${answerSettings.choices}`}
										currentItem={currentItem}
										pool={practicePool}
										count={answerSettings.choices}
										progress={tracker.progress()}
										onCorrect={handleCorrect}
										onSkip={handleSkip}
										onWrong={handleWrong}
									/>
								) : (
									<Input
										key={questionKey}
										currentItem={currentItem}
										onCorrect={handleCorrect}
										onSkip={handleSkip}
										onWrong={handleWrong}
										onHint={tracker.hint}
									/>
								)}
							</div>
							<section
								className="practice-stats"
								aria-label={t("practice.progress.label")}
							>
								<span>{t("practice.progress.answered", { count: completed })}</span>
								<span>{t("practice.progress.streak", { count: streak })}</span>
							</section>
						</main>
						<Toast toast={toast} />
						<footer className="app-footer">
							<span>{t("practice.footer.tagline")}</span>
							<a
								href="https://github.com/Rodrigo-Matuz/kanatype"
								target="_blank"
								rel="noopener noreferrer"
							>
								{t("practice.footer.github")}{" "}
								<ExternalLink aria-hidden="true" size={14} />
							</a>
							<a
								href="https://github.com/Rodrigo-Matuz/kanatype/blob/main/docs/DATA_SOURCES.md"
								target="_blank"
								rel="noopener noreferrer"
							>
								{t("practice.footer.sources")}{" "}
								<ExternalLink aria-hidden="true" size={14} />
							</a>
						</footer>
					</div>
				}
			/>
			<Route path="/table" element={<TablePage />} />
		</Routes>
	);
}
