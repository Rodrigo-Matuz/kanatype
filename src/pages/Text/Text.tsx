import { ArrowLeft, FilePlus, Library } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import StartAction from "@/components/practice/StartActions";
import AddText from "@/components/text/AddText";
import LibraryList from "@/components/text/LibraryList";
import ResultView, { type SaveState } from "@/components/text/ResultView";
import TypingRun from "@/components/text/TypingRun";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { Toast, useToast } from "@/components/ui/toast";
import { useCardCount } from "@/hooks/storage/useCardCount";
import { useTextServices } from "@/hooks/storage/useTextServices";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	recordHistory,
	type TextLength,
	textLength,
	textLinesAsSpaces,
	usePreference,
} from "@/lib/core/preferences";
import type { ChallengeResult } from "@/lib/storage/challengeLog";
import { onLibraryChanged } from "@/lib/storage/changes";
import type { LibraryUsage, TextRecord, TextSummary } from "@/lib/textTyping/library";
import { buildPassages, type PassageLength, pickPassage } from "@/lib/textTyping/passages";
import { metrics as measure, type TypingMetrics, type TypingState } from "@/lib/textTyping/typing";

const CHARS_TARGET = 300;

/** The passage length for a chosen option; `chars` stands for a target of 300 characters. */
function lengthSpec(length: TextLength): PassageLength {
	return length === "chars" ? { kind: "chars", target: CHARS_TARGET } : { kind: length };
}

type Section = "library" | "add";
type Run = { text: TextRecord; index: number; attempt: number };
type Outcome = { metrics: TypingMetrics; saved: SaveState; earlier: ChallengeResult[] };

/** Your own texts: a library to add to, a typing run through one passage, and its result. */
export default function TextPage() {
	const { t, tr } = useLanguage();
	const services = useTextServices();
	const navigate = useNavigate();
	const cardCount = useCardCount();
	const [recording] = usePreference(recordHistory);
	const [length, setLength] = usePreference(textLength);
	const [linesAsSpaces, setLinesAsSpaces] = usePreference(textLinesAsSpaces);
	const { toast, show } = useToast();
	const [texts, setTexts] = useState<TextSummary[]>([]);
	const [usage, setUsage] = useState<LibraryUsage>({ count: 0, bytes: 0 });
	const [runCounts, setRunCounts] = useState<Record<string, number>>({});
	const [version, setVersion] = useState(0);
	const [section, setSection] = useState<Section>("library");
	const [run, setRun] = useState<Run | null>(null);
	const [outcome, setOutcome] = useState<Outcome | null>(null);
	const library = services.state === "ready" ? services.library : null;

	// The library list, reloaded after every change to it.
	// biome-ignore lint/correctness/useExhaustiveDependencies: version is the reload trigger
	useEffect(() => {
		if (!library) return;
		let cancelled = false;
		const challenges = services.state === "ready" ? services.challenges : null;
		void Promise.all([
			library.list(),
			library.usage(),
			challenges ? challenges.countsByText().catch(() => ({})) : Promise.resolve({}),
		]).then(([list, used, counts]) => {
			if (cancelled) return;
			setTexts(list);
			setUsage(used);
			setRunCounts(counts);
		});
		return () => {
			cancelled = true;
		};
	}, [library, version]);
	const changed = useCallback(() => setVersion((v) => v + 1), []);
	// An AI assistant may add, edit or delete texts while this page is open.
	useEffect(() => onLibraryChanged(changed), [changed]);

	const passages = useMemo(
		() =>
			run
				? buildPassages(run.text.content, lengthSpec(length), {
						lineBreaksAsSpaces: linesAsSpaces,
					})
				: [],
		[run, length, linesAsSpaces],
	);
	const index = Math.min(run?.index ?? 0, Math.max(0, passages.length - 1));

	const start = async (id: string, randomPassage = false) => {
		if (!library) return;
		const text = await library.get(id);
		if (!text) {
			changed();
			return;
		}
		const built = buildPassages(text.content, lengthSpec(length), {
			lineBreaksAsSpaces: linesAsSpaces,
		});
		if (built.length === 0) {
			show(t("text.challenge.empty"), "error");
			return;
		}
		setOutcome(null);
		setRun({ text, index: randomPassage ? pickPassage(built, Math.random) : 0, attempt: 0 });
	};

	const startRandom = () => {
		if (texts.length === 0) return;
		const pick = pickPassage(
			texts.map((text) => text.id),
			Math.random,
			-1,
		);
		void start(texts[pick].id, true);
	};

	const restart = (next?: Partial<Run>) =>
		setRun((current) =>
			current ? { ...current, attempt: current.attempt + 1, ...next } : current,
		);

	const finished = async (state: TypingState) => {
		if (!run) return;
		const result = measure(state);
		const textId = run.text.id;
		let saved: SaveState = result.typed === 0 ? "none" : recording ? "saved" : "off";
		let earlier: ChallengeResult[] = [];
		if (services.state === "ready" && services.challenges) {
			try {
				earlier = await services.challenges.list({ textId, limit: 8 });
				if (recording && result.typed > 0) {
					const at = Date.now();
					await services.challenges.record({ textId, at, metrics: result });
					await services.library.markPracticed(textId, at);
				}
			} catch {
				saved = "failed";
			}
		}
		setOutcome({ metrics: result, saved, earlier });
	};

	const back = () => {
		setRun(null);
		setOutcome(null);
		changed();
	};

	return (
		<div className="app-shell settings-shell friendly">
			<Header mode="text" />
			<PageMain className="settings-main text-main">
				{!run && (
					<StartAction
						kind="revise"
						cardCount={cardCount}
						onClick={() => navigate("/cards")}
					/>
				)}
				<div className="settings-intro">
					<p className="eyebrow">{t("text.eyebrow")}</p>
					<Headline>{t("text.title")}</Headline>
					<p>{t("text.intro")}</p>
				</div>

				{services.state === "loading" && (
					<p className="text-hint">{t("text.library.loading")}</p>
				)}
				{services.state === "unavailable" && (
					<output className="text-hint">
						{t("text.library.unavailable")}{" "}
						<Link to="/settings/data">{t("text.library.details")}</Link>
					</output>
				)}

				{library && !run && (
					<>
						<SegmentedControl
							className="cards-modes text-tabs"
							legendClassName="sr-only"
							legend={t("text.tabs.label")}
							value={section}
							onChange={setSection}
							options={[
								{
									value: "library",
									label: (
										<>
											<Library aria-hidden="true" size={18} />
											{t("text.tabs.library")}
										</>
									),
								},
								{
									value: "add",
									label: (
										<>
											<FilePlus aria-hidden="true" size={18} />
											{t("text.tabs.add")}
										</>
									),
								},
							]}
						/>
						{section === "library" && (
							<LibraryList
								library={library}
								texts={texts}
								usage={usage}
								challenges={services.state === "ready" ? services.challenges : null}
								runCounts={runCounts}
								showPractised={recording}
								onPractise={(id) => void start(id)}
								onRandom={startRandom}
								onAdd={() => setSection("add")}
								onChanged={changed}
								notify={show}
							/>
						)}
						{section === "add" && (
							<AddText library={library} onChanged={changed} notify={show} />
						)}
						{services.state === "ready" && !services.persistent && (
							<p className="text-note">{t("text.library.browser")}</p>
						)}
					</>
				)}

				{library && run && (
					<section className="text-section" aria-label={run.text.title}>
						<div className="text-section-head">
							<h2>{run.text.title}</h2>
							<Button type="button" variant="outline" onClick={back}>
								<ArrowLeft aria-hidden="true" size={18} />
								{t("text.challenge.back")}
							</Button>
						</div>
						<div className="text-options">
							<SegmentedControl
								className="settings-control"
								legend={t("text.challenge.length")}
								value={length}
								onChange={(next) => {
									setLength(next);
									restart({ index: 0 });
									setOutcome(null);
								}}
								options={(["paragraph", "chars", "whole"] as const).map(
									(value) => ({
										value,
										label: t(`text.challenge.length.${value}`),
									}),
								)}
							/>
							<label className="text-check">
								<input
									type="checkbox"
									checked={linesAsSpaces}
									onChange={(event) => {
										setLinesAsSpaces(event.target.checked);
										restart({ index: 0 });
										setOutcome(null);
									}}
								/>
								<span>
									{t("text.challenge.lineBreaks")}
									<small>{tr("text.challenge.lineBreaksHelp")}</small>
								</span>
							</label>
						</div>
						{passages.length > 1 && (
							<div className="text-passages">
								<span aria-live="polite">
									{t("text.challenge.passage", {
										n: index + 1,
										total: passages.length,
									})}
								</span>
								<div className="text-actions">
									<Button
										type="button"
										size="sm"
										variant="outline"
										disabled={index === 0}
										onClick={() => {
											restart({ index: index - 1 });
											setOutcome(null);
										}}
									>
										{t("text.challenge.previous")}
									</Button>
									<Button
										type="button"
										size="sm"
										variant="outline"
										disabled={index >= passages.length - 1}
										onClick={() => {
											restart({ index: index + 1 });
											setOutcome(null);
										}}
									>
										{t("text.challenge.next")}
									</Button>
									<Button
										type="button"
										size="sm"
										variant="outline"
										onClick={() => {
											restart({
												index: pickPassage(passages, Math.random, index),
											});
											setOutcome(null);
										}}
									>
										{t("text.challenge.shuffle")}
									</Button>
								</div>
							</div>
						)}
						{passages.length === 0 ? (
							<p className="text-hint">{t("text.challenge.empty")}</p>
						) : outcome ? (
							<ResultView
								metrics={outcome.metrics}
								saved={outcome.saved}
								earlier={outcome.earlier}
								hasNext={passages.length > 1}
								onAgain={() => {
									restart();
									setOutcome(null);
								}}
								onNext={() => {
									restart({ index: (index + 1) % passages.length });
									setOutcome(null);
								}}
								onBack={back}
							/>
						) : (
							<TypingRun
								key={`${run.text.id}:${index}:${run.attempt}:${length}:${linesAsSpaces}`}
								passage={passages[index]}
								onFinish={(state) => void finished(state)}
								onRestart={() => restart()}
								onBack={back}
							/>
						)}
					</section>
				)}
			</PageMain>
			<Toast toast={toast} />
			<ScrollToTop />
		</div>
	);
}
