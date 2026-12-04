import { SkipForward } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { Progress } from "@/lib/adaptive/model";
import { buildChoices, type ChoiceCount, choiceColumns } from "@/lib/choices";
import type { JapaneseItem } from "@/types";

type Props = {
	currentItem: JapaneseItem;
	pool: readonly JapaneseItem[];
	count: ChoiceCount;
	/** Background progress snapshot, used to pick tempting distractors. */
	progress?: Progress;
	onCorrect: () => void;
	onSkip: () => void;
	/** Called with the rejected option's label (used by the background progress tracker). */
	onWrong: (answer: string) => void;
};

const typingTarget = (target: EventTarget | null) => {
	const element = target as Element | null;
	return (
		typeof element?.closest === "function" &&
		element.closest("input, select, textarea, [contenteditable]") !== null
	);
};

export default function ChoiceAnswer({
	currentItem,
	pool,
	count,
	progress,
	onCorrect,
	onSkip,
	onWrong,
}: Props) {
	const { language, t } = useLanguage();
	const meaningQuestion = currentItem.type === "kanji" && currentItem.question === "meaning";
	// Options are fixed per mount; the parent keys this component by question and grid size.
	const [choices] = useState(() =>
		buildChoices(currentItem, pool, count, language, { progress, now: Date.now() }),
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
	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (event.repeat || event.altKey || event.ctrlKey || event.metaKey) return;
			if (typingTarget(event.target) || !/^[1-9]$/.test(event.key)) return;
			event.preventDefault();
			choose.current(Number(event.key) - 1);
		}
		window.addEventListener("keydown", onKeyDown);
		return () => window.removeEventListener("keydown", onKeyDown);
	}, []);

	const status = solved
		? t("answer.feedback.correct")
		: wrong.size > 0
			? t("answer.feedback.wrong")
			: t("choice.feedback.idle", { count: choices.length });

	return (
		<div className="answer-area choice-area">
			<fieldset className="choice-fieldset">
				<legend className="answer-label">
					{t("choice.label")}{" "}
					<span>
						·{" "}
						{meaningQuestion
							? t(language === "pt-BR" ? "answer.meaningPt" : "answer.meaning")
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
							<button
								key={choice.label}
								type="button"
								className={`choice-option choice-${state}`}
								data-state={state}
								disabled={solved || state === "wrong"}
								onClick={() => choose.current(index)}
							>
								<span className="choice-key" aria-hidden="true">
									{index + 1}
								</span>
								<span className="choice-text">{choice.label}</span>
							</button>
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
