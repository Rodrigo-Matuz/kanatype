import { ArrowRight, Check, Eye, SkipForward, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Verdict } from "@/components/motion/Verdict";
import { Button } from "@/components/ui/button";
import { getLocalizedMeanings } from "@/data/jlpt/meanings";
import { useKeyboardHints } from "@/hooks/ui/useKeyboardHints";
import { useLanguage } from "@/i18n/LanguageProvider";
import { hasModifier, isComposing, useShortcut } from "@/lib/core/shortcuts";
import { isCorrectAnswer } from "@/lib/jlpt/answers";
import { type KanjiAnswer, readingOptions } from "@/lib/jlpt/readings";
import { touchFirst } from "@/lib/platform/platform";
import { normalizeAnswer } from "@/lib/practice/practice";
import { readingLabel } from "@/lib/practice/readingLabel";
import type { JapaneseItem } from "@/types";

type Props = {
	currentItem: JapaneseItem;
	/** Identifies the question; a new one resets the field without replacing it. */
	questionKey: string;
	/** What a kanji question asks for. */
	kanji?: KanjiAnswer;
	onCorrect: () => void;
	onSkip: () => void;
	/** Called with the rejected answer (used by the background progress tracker). */
	onWrong: (answer: string) => void;
	onHint?: () => void;
	/** Called as the answer is typed (speed tracking times its first key). */
	onTyping?: () => void;
};

// Tapping these buttons must not take focus from the answer field: on phones that would close
// the on-screen keyboard between questions.
/** Stops a mouse press on a button from moving focus out of the answer field. */
const keepFocus = (event: React.MouseEvent) => event.preventDefault();

/**
 * The typed answer area. One `<input>` stays mounted across questions (a new `questionKey` resets
 * it) so a phone's keyboard stays open. Enter checks the answer, Shift+Enter skips, and holding
 * Tab shows the hint for as long as it is held; Shift+Tab is left alone so focus can leave the
 * field. The field is focused automatically only on devices that are not touch-first.
 */
export default function Input({
	currentItem,
	questionKey,
	kanji = "meaning",
	onCorrect,
	onSkip,
	onWrong,
	onHint,
	onTyping,
}: Props) {
	const { language, t, tr } = useLanguage();
	const hints = useKeyboardHints();
	const meaningQuestion = currentItem.type === "kanji" && currentItem.question === "meaning";
	const meanings = getLocalizedMeanings(currentItem, language);
	// The hint gives what this question asks for: the meanings, or the readings in that script.
	const hint =
		currentItem.type === "kanji"
			? kanji === "meaning"
				? meanings?.length
					? t("answer.hint.meanings", { meanings: meanings.join(", ") })
					: t("reference.meaningMissing")
				: t("answer.hint.readings", {
						readings: readingOptions(currentItem, kanji).join(", "),
					})
			: t("answer.hint.reading", { reading: readingLabel(currentItem.romaji, language) });
	const [answer, setAnswer] = useState("");
	const [feedback, setFeedback] = useState<"idle" | "correct" | "wrong">("idle");
	// How many wrong answers there have been: the shake alternates direction so it plays each time.
	const [wrongs, setWrongs] = useState(0);
	const [showHint, setShowHint] = useState(false);
	/** Tab is held: the hint is shown only for as long as it is. */
	const [peeking, setPeeking] = useState(false);
	const hinted = useRef(false);
	const inputRef = useRef<HTMLInputElement>(null);
	const answered = useRef(false);

	// The same <input> stays across questions (replacing it would close a phone's keyboard), so a
	// new question resets its state here instead of remounting.
	const [shownKey, setShownKey] = useState(questionKey);
	if (shownKey !== questionKey) {
		setShownKey(questionKey);
		setAnswer("");
		setFeedback("idle");
		setShowHint(false);
		setPeeking(false);
		hinted.current = false;
		answered.current = false;
	}

	// With a mouse and keyboard, every question is ready to type. On touch screens focusing would
	// open the keyboard (and scroll) uninvited, e.g. while changing scripts; the keyboard opens
	// when the field is tapped and then stays open from question to question.
	// biome-ignore lint/correctness/useExhaustiveDependencies: re-run per question
	useEffect(() => {
		if (!touchFirst()) inputRef.current?.focus();
	}, [questionKey]);

	// A hint is recorded once per question, however it was asked for.
	function noteHint() {
		if (hinted.current) return;
		hinted.current = true;
		onHint?.();
	}

	// Desktop keyboard: hold Tab to peek at the hint without leaving the field (releasing hides
	// it), Shift+Enter skips. Shift+Tab is left alone, so focus can still leave the field.
	const fromAnswerField = (event: KeyboardEvent) => event.target === inputRef.current;
	useShortcut(
		(event) => {
			if (!fromAnswerField(event) || isComposing(event) || feedback === "correct") return;
			if (event.key === "Tab" && !hasModifier(event, { shift: true })) {
				event.preventDefault();
				noteHint();
				setPeeking(true);
				return true;
			}
			if (event.key === "Enter" && event.shiftKey && !hasModifier(event)) {
				event.preventDefault();
				onSkip();
				return true;
			}
		},
		{ layer: "page" },
	);
	useShortcut(
		(event) => {
			if (event.key === "Tab") setPeeking(false);
		},
		{ layer: "page", phase: "keyup", whileModal: true },
	);
	// Losing focus or the window while Tab is down must not leave the hint showing.
	useEffect(() => {
		if (!peeking) return;
		const stop = () => setPeeking(false);
		const input = inputRef.current;
		input?.addEventListener("blur", stop);
		document.addEventListener("visibilitychange", stop);
		return () => {
			input?.removeEventListener("blur", stop);
			document.removeEventListener("visibilitychange", stop);
		};
	}, [peeking]);

	function checkAnswer(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!normalizeAnswer(answer) || answered.current) return;

		if (isCorrectAnswer(answer, currentItem, language, kanji)) {
			answered.current = true;
			setFeedback("correct");
			onCorrect();
		} else {
			setFeedback("wrong");
			setWrongs((count) => count + 1);
			onWrong(answer);
			setAnswer("");
		}
	}

	return (
		<div className="answer-area" data-hints={hints ? "on" : "off"}>
			<form onSubmit={checkAnswer} className="answer-form">
				<label htmlFor="romaji-answer" className="answer-label">
					{t("answer.label")}{" "}
					<span>
						·{" "}
						{meaningQuestion
							? t(kanji === "meaning" ? "answer.meaning" : `answer.kanji.${kanji}`)
							: t("answer.romaji")}
					</span>
				</label>
				<Verdict
					className={`answer-control ${feedback === "wrong" ? "answer-wrong" : ""} ${feedback === "correct" ? "answer-correct" : ""}`}
					verdict={
						feedback === "wrong"
							? "wrong"
							: feedback === "correct"
								? "right"
								: undefined
					}
					turn={wrongs}
				>
					<input
						aria-invalid={feedback === "wrong" || undefined}
						id="romaji-answer"
						ref={inputRef}
						type="text"
						value={answer}
						onChange={(event) => {
							if (answered.current) return;
							if (event.target.value) onTyping?.();
							setAnswer(event.target.value);
							if (feedback === "wrong") setFeedback("idle");
						}}
						placeholder={t(
							meaningQuestion && kanji === "meaning"
								? "answer.placeholder.meaning"
								: "answer.placeholder.reading",
						)}
						autoComplete="off"
						spellCheck={false}
						autoCapitalize="off"
						aria-describedby="answer-feedback"
						// Stays editable after a correct answer (typing is ignored until the next
						// question): a disabled or read-only field makes phones hide the keyboard,
						// only to bring it back a moment later.
					/>
					{/* The verdict as a shape as well as a colour. */}
					{feedback === "wrong" && (
						<X className="answer-mark" aria-hidden="true" size={22} />
					)}
					{feedback === "correct" && (
						<Check className="answer-mark" aria-hidden="true" size={22} />
					)}
					<Button
						type="submit"
						disabled={!answer.trim() || feedback === "correct"}
						onMouseDown={keepFocus}
					>
						<span className="answer-check-text">{t("answer.check")}</span>
						<ArrowRight aria-hidden="true" size={16} />
					</Button>
				</Verdict>
			</form>
			{hints && <p className="answer-shortcuts">{tr("answer.shortcuts")}</p>}
			<div className="answer-meta">
				<output
					id="answer-feedback"
					aria-live="polite"
					data-wrong={feedback === "wrong" ? "" : undefined}
					data-idle={feedback === "idle" && !showHint && !peeking ? "" : undefined}
				>
					{feedback === "correct"
						? t("answer.feedback.correct")
						: peeking
							? hint
							: feedback === "wrong"
								? t("answer.feedback.wrong")
								: showHint
									? hint
									: tr("answer.feedback.idle")}
				</output>
				<div className="answer-actions">
					<Button
						type="button"
						size="sm"
						variant="ghost"
						onMouseDown={keepFocus}
						onClick={() => {
							noteHint();
							setShowHint(true);
							setFeedback("idle");
						}}
						disabled={feedback === "correct"}
					>
						<Eye aria-hidden="true" size={16} /> {t("answer.hint")}
					</Button>
					<Button
						type="button"
						size="sm"
						variant="ghost"
						onMouseDown={keepFocus}
						onClick={onSkip}
						aria-keyshortcuts="Shift+Enter"
						disabled={feedback === "correct"}
					>
						<SkipForward aria-hidden="true" size={16} /> {t("answer.skip")}
					</Button>
				</div>
			</div>
		</div>
	);
}
