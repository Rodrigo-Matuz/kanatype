import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Graded, gradeCard, hintFor, isSimple } from "@/lib/cards/grade";
import type { CardLibrary, CardRecord } from "@/lib/cards/library";
import { answerCurrent, startReview, summarize } from "@/lib/cards/review";

type Props = {
	/** The cards to review: the deck being looked at. */
	cards: readonly CardRecord[];
	library: CardLibrary;
	/** Whether how well each card is known is written down (the "Record history" setting). */
	recording: boolean;
	onExit: () => void;
};

/** A run through a deck: front, answer, next. No hard or easy buttons: the answer decides. */
export default function CardReview({ cards, library, recording, onExit }: Props) {
	const { t } = useLanguage();
	const [state, setState] = useState(() => startReview(cards, Math.random));
	const [typed, setTyped] = useState("");
	const [hinted, setHinted] = useState(false);
	const [feedback, setFeedback] = useState<Graded | null>(null);
	const shownAt = useRef(0);
	const input = useRef<HTMLInputElement>(null);
	const next = useRef<HTMLButtonElement>(null);

	const byId = useMemo(() => new Map(cards.map((card) => [card.id, card])), [cards]);
	const card = state.currentId === null ? null : (byId.get(state.currentId) ?? null);
	const current = card ? { ...card, memory: state.memories[card.id] ?? card.memory } : null;

	// The clock for a front-only card starts when the card appears.
	// biome-ignore lint/correctness/useExhaustiveDependencies: the card changing is the trigger
	useEffect(() => {
		shownAt.current = performance.now();
		input.current?.focus();
	}, [state.currentId, state.answers.length]);
	useEffect(() => {
		if (feedback) next.current?.focus();
	}, [feedback]);

	const record = (id: string, graded: Graded) => {
		if (recording) void library.saveMemory(id, graded.memory).catch(() => undefined);
	};
	const advance = (graded: Graded) => {
		setState((s) => answerCurrent(s, cards, graded.result, graded.memory, Math.random));
		setTyped("");
		setHinted(false);
		setFeedback(null);
	};

	if (current === null) {
		const summary = summarize(state);
		if (summary.answered === 0) {
			return (
				<section className="text-section">
					<p className="text-hint">{t("cards.review.empty")}</p>
					<div className="text-actions">
						<Button type="button" variant="outline" onClick={onExit}>
							{t("cards.review.back")}
						</Button>
					</div>
				</section>
			);
		}
		return (
			<section className="text-section review-done" aria-labelledby="review-done">
				<h2 id="review-done">{t("cards.review.doneTitle")}</h2>
				<p className="review-stat">
					{t("cards.review.doneSummary", {
						count: summary.answered,
						percent: Math.round(summary.average * 100),
					})}
				</p>
				{summary.toPractise.length > 0 && (
					<>
						<h3>{t("cards.review.practiseMore")}</h3>
						<ul className="review-weak">
							{summary.toPractise.slice(0, 5).map((id) => (
								<li key={id} lang="ja">
									{byId.get(id)?.front}
								</li>
							))}
						</ul>
					</>
				)}
				<div className="text-actions">
					<Button
						type="button"
						variant="default"
						onClick={() => setState(startReview(cards, Math.random))}
					>
						{t("cards.review.again")}
					</Button>
					<Button type="button" variant="outline" onClick={onExit}>
						{t("cards.review.back")}
					</Button>
				</div>
			</section>
		);
	}

	const simple = isSimple(current);
	const step = state.answers.length + 1;

	return (
		<section className="text-section review" aria-labelledby="review-front">
			<div className="text-section-head">
				<p className="review-progress" aria-live="polite">
					{t("cards.review.progress", { n: step, total: state.length })}
				</p>
				<Button type="button" variant="outline" size="sm" onClick={onExit}>
					{t("cards.review.stop")}
				</Button>
			</div>

			<h2 id="review-front" className="review-front" lang="ja">
				{current.front}
			</h2>

			{simple ? (
				<>
					<p className="text-hint">{t("cards.review.timed")}</p>
					<div className="text-actions review-choices">
						<Button
							type="button"
							variant="default"
							onClick={() => {
								const graded = gradeCard(current, {
									kind: "remembered",
									remembered: true,
									timeMs: performance.now() - shownAt.current,
								});
								record(current.id, graded);
								advance(graded);
							}}
						>
							{t("cards.review.remember")}
						</Button>
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								const graded = gradeCard(current, {
									kind: "remembered",
									remembered: false,
									timeMs: performance.now() - shownAt.current,
								});
								record(current.id, graded);
								advance(graded);
							}}
						>
							{t("cards.review.forgot")}
						</Button>
					</div>
				</>
			) : feedback === null ? (
				<form
					className="text-form"
					onSubmit={(event) => {
						event.preventDefault();
						const graded = gradeCard(current, { kind: "typed", typed, hinted });
						record(current.id, graded);
						setFeedback(graded);
					}}
				>
					<label className="text-label" htmlFor="review-typed">
						{t("cards.review.typeLabel")}
					</label>
					<input
						id="review-typed"
						ref={input}
						className="text-input"
						value={typed}
						onChange={(event) => setTyped(event.target.value)}
						autoComplete="off"
						autoCapitalize="off"
						spellCheck={false}
					/>
					{hinted && (
						<p className="review-hint" lang="ja">
							{t("cards.review.hintShown", { hint: hintFor(current.answers[0]) })}
						</p>
					)}
					<div className="text-actions">
						<Button type="submit" variant="default" disabled={typed.trim() === ""}>
							{t("cards.review.check")}
						</Button>
						{!hinted && (
							<Button type="button" variant="outline" onClick={() => setHinted(true)}>
								{t("cards.review.hint")}
							</Button>
						)}
						<Button
							type="button"
							variant="outline"
							onClick={() => {
								const graded = gradeCard(current, { kind: "skipped" });
								record(current.id, graded);
								setFeedback(graded);
							}}
						>
							{t("cards.review.skip")}
						</Button>
					</div>
					{hinted && <p className="text-hint">{t("cards.review.hintCap")}</p>}
				</form>
			) : (
				<div className="review-feedback">
					<p className="review-verdict" data-verdict={feedback.match?.verdict ?? "wrong"}>
						{t(`cards.review.verdict.${feedback.match?.verdict ?? "skipped"}`)}{" "}
						<span className="review-score">
							{t("cards.review.score", {
								percent: Math.round(feedback.result * 100),
							})}
						</span>
					</p>
					{typed.trim() !== "" && (
						<p className="text-hint" lang="ja">
							{t("cards.review.youTyped", { typed })}
						</p>
					)}
					<p className="review-answer" lang="ja">
						{t(
							current.answers.length > 1
								? "cards.review.accepted"
								: "cards.review.answer",
							{
								answer: current.answers.join(" | "),
							},
						)}
					</p>
					<div className="text-actions">
						<Button
							type="button"
							variant="default"
							ref={next}
							onClick={() => advance(feedback)}
						>
							{t("cards.review.next")}
						</Button>
					</div>
				</div>
			)}

			<p className="text-hint review-note">
				{recording ? (
					t("cards.review.historyOn")
				) : (
					<>
						{t("cards.review.historyOff")}{" "}
						<Link to="/settings">{t("cards.review.settings")}</Link>
					</>
				)}
			</p>
		</section>
	);
}
