import { ArrowLeft, ArrowRight, Check, Eye, RotateCcw, SkipForward, Square, X } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import CardTextSize from "@/components/cards/CardTextSize";
import { Button } from "@/components/ui/button";
import { Kbd } from "@/components/ui/kbd";
import { useKeepAboveKeyboard } from "@/hooks/ui/useKeepAboveKeyboard";
import { useKeyboardHints } from "@/hooks/ui/useKeyboardHints";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Graded, gradeCard, hintFor, isSimple } from "@/lib/cards/grade";
import type { CardLibrary, CardRecord } from "@/lib/cards/library";
import { answerCurrent, startReview, summarize } from "@/lib/cards/review";
import { cardScale } from "@/lib/cards/textSize";
import { cardTextSize, usePreference } from "@/lib/core/preferences";
import { hasModifier, isComposing, isTypingTarget, useShortcut } from "@/lib/core/shortcuts";
import type { CardReviewLog, ReviewMode } from "@/lib/storage/cardReviewLog";

/** A key cap sitting inside a button takes the button's colours. */
const BUTTON_KEY = "ml-2 border-current/40 bg-transparent text-current";

type Props = {
	/** The cards to review: the deck being looked at. */
	cards: readonly CardRecord[];
	library: CardLibrary;
	/** Where each answer is written, with the memory; null when there is nowhere to write. */
	reviews?: CardReviewLog | null;
	/** Whether how well each card is known is written down (the "Record history" setting). */
	recording: boolean;
	onExit: () => void;
};

/** The headline for an answer; a right answer typed with a hint says so, since its score is capped. */
function verdictKey(graded: Graded) {
	const capped = graded.match?.verdict;
	const plain = graded.uncapped?.verdict;
	if (capped !== undefined && capped !== plain && (plain === "exact" || plain === "close")) {
		return plain === "exact"
			? "cards.review.verdict.hintedExact"
			: "cards.review.verdict.hintedClose";
	}
	return `cards.review.verdict.${capped ?? "skipped"}` as "cards.review.verdict.exact";
}

/** A run through a deck: front, answer, next. No hard or easy buttons: the answer decides. */
export default function CardReview({ cards, library, reviews = null, recording, onExit }: Props) {
	const { t, tr } = useLanguage();
	const [state, setState] = useState(() => startReview(cards, Math.random));
	const [typed, setTyped] = useState("");
	/** A hint was looked at for this card, by any means: the score is capped. */
	const [hinted, setHinted] = useState(false);
	/** The hint stays on screen (the button), instead of only while Tab is held. */
	const [pinned, setPinned] = useState(false);
	const [peeking, setPeeking] = useState(false);
	const keyboardHints = useKeyboardHints();
	const [size, setSize] = usePreference(cardTextSize);
	const [feedback, setFeedback] = useState<Graded | null>(null);
	const shownAt = useRef(0);
	const input = useRef<HTMLInputElement>(null);
	const next = useRef<HTMLButtonElement>(null);
	const actions = useRef<HTMLDivElement>(null);
	useKeepAboveKeyboard(actions, `${state.currentId} ${state.answers.length} ${hinted && pinned}`);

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

	/** What is written for an answer: the card's memory, and one line of review history. */
	const record = (
		id: string,
		graded: Graded,
		details: { mode: ReviewMode; hinted: boolean; timeMs: number | null },
	) => {
		if (!recording) return;
		void library.saveMemory(id, graded.memory).catch(() => undefined);
		void reviews
			?.record({
				cardId: id,
				at: Date.now(),
				mode: details.mode,
				result: graded.result,
				firstTry: !state.answers.some((answer) => answer.id === id),
				hinted: details.hinted,
				timeMs: details.timeMs,
			})
			.catch(() => undefined);
	};
	const advance = (graded: Graded) => {
		setState((s) => answerCurrent(s, cards, graded.result, graded.memory, Math.random));
		setTyped("");
		setHinted(false);
		setPinned(false);
		setPeeking(false);
		setFeedback(null);
	};

	const answerSimple = (remembered: boolean) => {
		if (!current) return;
		const timeMs = performance.now() - shownAt.current;
		const graded = gradeCard(current, { kind: "remembered", remembered, timeMs });
		// Only a yes is timed: a miss, like a skip or a peek, never is.
		record(current.id, graded, {
			mode: "remembered",
			hinted: false,
			timeMs: remembered ? timeMs : null,
		});
		advance(graded);
	};
	const skip = () => {
		if (!current) return;
		const graded = gradeCard(current, { kind: "skipped" });
		record(current.id, graded, { mode: "skipped", hinted, timeMs: null });
		setFeedback(graded);
	};

	// Keys, so the mouse is never needed: Z (remember) and X (don't remember) for a front-only card, both under the left hand; for a typed card hold Tab to
	// peek at the hint (it counts as a hint) and Shift+Enter to skip; Enter moves on after the
	// result. Nothing here fires while an input method is composing text.
	useShortcut(
		(event) => {
			if (!current || isComposing(event) || hasModifier(event)) return;
			if (isSimple(current)) {
				if (isTypingTarget(event.target) || event.repeat) return;
				// By the key's place on the keyboard as well as its letter, so Z and X work in a
				// Japanese layout or with kana input on, where the letter typed is a kana.
				const key = event.key.toLowerCase();
				const yes = key === "z" || event.code === "KeyZ";
				const no = key === "x" || event.code === "KeyX";
				if (yes || no) {
					event.preventDefault();
					answerSimple(yes);
					return true;
				}
				return;
			}
			if (feedback) {
				if (event.key === "Enter" && !event.repeat && event.target !== next.current) {
					event.preventDefault();
					advance(feedback);
					return true;
				}
				return;
			}
			if (event.key === "Tab" && !event.shiftKey && event.target === input.current) {
				event.preventDefault();
				setHinted(true);
				setPeeking(true);
				return true;
			}
			if (event.key === "Enter" && event.shiftKey && event.target === input.current) {
				event.preventDefault();
				skip();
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
		const field = input.current;
		field?.addEventListener("blur", stop);
		document.addEventListener("visibilitychange", stop);
		return () => {
			field?.removeEventListener("blur", stop);
			document.removeEventListener("visibilitychange", stop);
		};
	}, [peeking]);

	if (current === null) {
		const summary = summarize(state);
		if (summary.answered === 0) {
			return (
				<section className="text-section">
					<p className="text-hint">{t("cards.review.empty")}</p>
					<div className="text-actions">
						<Button type="button" variant="outline" onClick={onExit}>
							<ArrowLeft aria-hidden="true" size={16} />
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
						<RotateCcw aria-hidden="true" size={16} />
						{t("cards.review.again")}
					</Button>
					<Button type="button" variant="outline" onClick={onExit}>
						<ArrowLeft aria-hidden="true" size={16} />
						{t("cards.review.back")}
					</Button>
				</div>
			</section>
		);
	}

	const simple = isSimple(current);
	const step = state.answers.length + 1;

	return (
		<section
			className="text-section review"
			aria-labelledby="review-front"
			style={{ "--card-scale": cardScale(size) } as React.CSSProperties}
		>
			<div className="text-section-head">
				<p className="review-progress" aria-live="polite">
					{t("cards.review.progress", { n: step, total: state.length })}
				</p>
				<div className="review-tools">
					<CardTextSize size={size} onChange={setSize} />
					<Button
						type="button"
						variant="outline"
						className="review-stop"
						onClick={onExit}
					>
						<Square aria-hidden="true" size={14} />
						{t("cards.review.stop")}
					</Button>
				</div>
			</div>

			<h2 id="review-front" className="review-front" lang="ja">
				{current.front}
			</h2>

			{simple ? (
				<>
					<p className="text-hint">{t("cards.review.timed")}</p>
					<div className="text-actions review-choices">
						<Button type="button" variant="default" onClick={() => answerSimple(true)}>
							<Check aria-hidden="true" size={16} />
							{t("cards.review.remember")}
							{keyboardHints && <Kbd className={BUTTON_KEY}>Z</Kbd>}
						</Button>
						<Button type="button" variant="outline" onClick={() => answerSimple(false)}>
							<X aria-hidden="true" size={16} />
							{t("cards.review.forgot")}
							{keyboardHints && <Kbd className={BUTTON_KEY}>X</Kbd>}
						</Button>
					</div>
					{keyboardHints && (
						<p className="text-hint review-keys">{tr("cards.review.keys.simple")}</p>
					)}
				</>
			) : feedback === null ? (
				<form
					className="text-form"
					onSubmit={(event) => {
						event.preventDefault();
						const graded = gradeCard(current, { kind: "typed", typed, hinted });
						record(current.id, graded, { mode: "typed", hinted, timeMs: null });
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
					{hinted && (pinned || peeking) && (
						<p className="review-hint" lang="ja">
							{t("cards.review.hintShown", { hint: hintFor(current.answers[0]) })}
						</p>
					)}
					<div className="text-actions review-actions" ref={actions}>
						<Button type="submit" variant="default" disabled={typed.trim() === ""}>
							{t("cards.review.check")}
							<ArrowRight aria-hidden="true" size={16} />
						</Button>
						{!pinned && (
							<Button
								type="button"
								variant="outline"
								onClick={() => {
									setHinted(true);
									setPinned(true);
									input.current?.focus();
								}}
							>
								<Eye aria-hidden="true" size={16} />
								{t("cards.review.hint")}
							</Button>
						)}
						<Button type="button" variant="outline" onClick={skip}>
							<SkipForward aria-hidden="true" size={16} />
							{t("cards.review.skip")}
						</Button>
					</div>
					{hinted && <p className="text-hint">{t("cards.review.hintCap")}</p>}
					{keyboardHints && (
						<p className="text-hint review-keys">{tr("cards.review.keys.typed")}</p>
					)}
				</form>
			) : (
				<div className="review-feedback">
					<p className="review-verdict" data-verdict={feedback.match?.verdict ?? "wrong"}>
						{t(verdictKey(feedback))}{" "}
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
							<ArrowRight aria-hidden="true" size={16} />
							{keyboardHints && <Kbd className={BUTTON_KEY}>Enter</Kbd>}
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
