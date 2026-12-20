import { SkipForward } from "lucide-react";
import { type CSSProperties, useRef, useState } from "react";
import { VerdictButton } from "@/components/motion/Verdict";
import { Button } from "@/components/ui/button";
import { useKeyboardHints } from "@/hooks/ui/useKeyboardHints";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { Progress } from "@/lib/adaptive/model";
import { hasModifier, isComposing, isTypingTarget, useShortcut } from "@/lib/core/shortcuts";
import type { KanjiAnswer } from "@/lib/jlpt/readings";
import { buildChoices, type ChoiceCount, choiceColumns } from "@/lib/practice/choices";
import type { JapaneseItem } from "@/types";

type Props = {
	currentItem: JapaneseItem;
	pool: readonly JapaneseItem[];
	count: ChoiceCount;
	/** What a kanji question asks for. */
	kanji?: KanjiAnswer;
	/** Background progress snapshot, used to pick tempting distractors. */
	progress?: Progress;
	onCorrect: () => void;
	onSkip: () => void;
	/** Called with the rejected option's label (used by the background progress tracker). */
	onWrong: (answer: string) => void;
};

/**
 * The multiple-choice answer area. The options are drawn once per mount, so the parent keys it by
 * question and grid size; a wrong option is disabled and the correct one ends the question. Keys
 * 1-9 pick an option on desktop (ignored while typing in a field, composing text or holding a
 * modifier); on touch the options are tapped.
 */
export default function ChoiceAnswer({
	currentItem,
	pool,
	count,
	kanji = "meaning",
	progress,
	onCorrect,
	onSkip,
	onWrong,
}: Props) {
	const { language, t, tr } = useLanguage();
	const hints = useKeyboardHints();
	const meaningQuestion = currentItem.type === "kanji" && currentItem.question === "meaning";
	// Options are fixed per mount; the parent keys this component by question and grid size.
	const [choices] = useState(() =>
		buildChoices(currentItem, pool, count, language, { progress, now: Date.now(), kanji }),
	);
	const [wrong, setWrong] = useState<ReadonlySet<number>>(() => new Set());
	const [solved, setSolved] = useState(false);
	const answered = useRef(false);
	const choose = useRef<(index: number) => void>(() => {});

	choose.current = (index: number) => {
		const choice = choices[index];
		if (!choice || answered.current || wrong.has(index)) return;
		if (choice.correct) {
			answered.current = true;
			setSolved(true);
			onCorrect();
		} else {
			setWrong((previous) => new Set(previous).add(index));
			onWrong(choice.label);
		}
	};

	// Desktop shortcut: digits pick options in reading order. Touch devices simply tap.
	useShortcut(
		(event) => {
			if (event.repeat || hasModifier(event) || isComposing(event)) return;
			if (isTypingTarget(event.target) || !/^[1-9]$/.test(event.key)) return;
			event.preventDefault();
			choose.current(Number(event.key) - 1);
			return true;
		},
		{ layer: "page" },
	);

	const status = solved
		? t("answer.feedback.correct")
		: wrong.size > 0
			? t("answer.feedback.wrong")
			: hints
				? tr("choice.feedback.idle", { count: choices.length })
				: t("choice.feedback.idleTap");

	return (
		<div className="answer-area choice-area" data-hints={hints ? "on" : "off"}>
			<fieldset className="choice-fieldset">
				<legend className="answer-label">
					{t("choice.label")}{" "}
					<span>
						·{" "}
						{meaningQuestion
							? t(kanji === "meaning" ? "answer.meaning" : `answer.kanji.${kanji}`)
							: t("answer.romaji")}
					</span>
				</legend>
				<div
					className="choice-grid"
					data-columns={choiceColumns(count)}
					style={{ "--choice-columns": choiceColumns(count) } as CSSProperties}
				>
					{choices.map((choice, index) => {
						const state =
							solved && choice.correct
								? "correct"
								: wrong.has(index)
									? "wrong"
									: "idle";
						return (
							<VerdictButton
								key={choice.label}
								type="button"
								verdict={
									state === "wrong"
										? "wrong"
										: state === "correct"
											? "right"
											: undefined
								}
								className={`choice-option choice-${state}`}
								data-state={state}
								disabled={solved || state === "wrong"}
								onClick={() => choose.current(index)}
							>
								<span className="choice-key" aria-hidden="true">
									{index + 1}
								</span>
								<span className="choice-text">{choice.label}</span>
							</VerdictButton>
						);
					})}
				</div>
			</fieldset>
			<div className="answer-meta">
				<output aria-live="polite">{status}</output>
				<div className="answer-actions">
					<Button
						type="button"
						size="sm"
						variant="ghost"
						onClick={onSkip}
						disabled={solved}
					>
						<SkipForward aria-hidden="true" size={16} /> {t("answer.skip")}
					</Button>
				</div>
			</div>
		</div>
	);
}
