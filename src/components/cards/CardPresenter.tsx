import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from "lucide-react";
import * as m from "motion/react-m";
import { useId, useRef, useState } from "react";
import CardTextSize from "@/components/cards/CardTextSize";
import { AnswerSwap, CardSwap } from "@/components/motion/CardSwap";
import { useAllowed } from "@/components/motion/context";
import { Button } from "@/components/ui/button";
import { useKeyboardHints } from "@/hooks/ui/useKeyboardHints";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type CardRecord, deckKey } from "@/lib/cards/library";
import { JUMP, moveBy, parseCardNumber } from "@/lib/cards/navigate";
import { cardScale } from "@/lib/cards/textSize";
import { cardTextSize, usePreference } from "@/lib/core/preferences";
import { hasModifier, isComposing, isTypingTarget, useShortcut } from "@/lib/core/shortcuts";
import { cardDirection, SCRUB_MS } from "@/lib/motion/presets";

type Props = { cards: readonly CardRecord[] };

/** The folder picker keeps focus after a choice; the left and right arrows still belong to the cards. */
const inSelect = (target: EventTarget | null) =>
	(target as Element | null)?.closest?.("select") != null;

/**
 * Looking through cards, or showing them to someone: one card at a time in large type. Tap the
 * card to show or hide its answer. The arrow keys and buttons move one card, Page Up and Page
 * Down (or the +10 and -10 buttons) ten at a time, Home and End go to the ends, and the slider
 * or the number box goes straight to any card. Nothing here changes a card or how well it is known.
 */
export default function CardPresenter({ cards }: Props) {
	const { language, t, tr } = useLanguage();
	const hints = useKeyboardHints();
	const id = useId();
	const [size, setSize] = usePreference(cardTextSize);
	const [index, setIndex] = useState(0);
	// Answers are shown unless hidden, for every card at once; Space or a tap flips it.
	const [answersShown, setAnswersShown] = useState(true);
	const [draft, setDraft] = useState<string | null>(null);
	// Which way the last move went, for the slide (full motion): 1 to a later card, -1 to an earlier one.
	const [direction, setDirection] = useState(1);
	// A change right after another one (dragging the slider, a held key) is a scrub: no ghost cards.
	const [scrubbing, setScrubbing] = useState(false);
	const lastMove = useRef(0);
	const lively = useAllowed("extra");
	const total = cards.length;
	const at = Math.min(index, Math.max(0, total - 1));
	const card = cards[at];

	const goTo = (position: number, way?: number) => {
		if (total === 0 || position === at) return;
		const now = performance.now();
		setScrubbing(now - lastMove.current < SCRUB_MS);
		lastMove.current = now;
		setDirection(way ?? cardDirection(at, position));
		setIndex(position);
	};
	// One step wraps round the ends, so the way is the key's own, not "later" or "earlier" by position.
	const go = (by: number) => goTo(moveBy(at, total, by), by < 0 ? -1 : 1);

	useShortcut(
		(event) => {
			if (isComposing(event) || hasModifier(event)) return;
			const sideways = event.key === "ArrowLeft" || event.key === "ArrowRight";
			if (isTypingTarget(event.target) && !(sideways && inSelect(event.target))) return;
			const to: Record<string, () => number> = {
				ArrowRight: () => moveBy(at, total, 1),
				ArrowLeft: () => moveBy(at, total, -1),
				ArrowDown: () => moveBy(at, total, JUMP),
				ArrowUp: () => moveBy(at, total, -JUMP),
				"<": () => 0,
				">": () => total - 1,
			};
			// The keys marked < and > are the comma and period keys; Shift is not needed to reach them.
			const key = event.code === "Comma" ? "<" : event.code === "Period" ? ">" : event.key;
			const target = to[key];
			if (!target) return;
			event.preventDefault();
			goTo(target(), key === "ArrowLeft" || key === "ArrowUp" || key === "<" ? -1 : 1);
			return true;
		},
		{ layer: "page" },
		total > 1,
	);

	// Space flips every answer at once. It is taken on both key down and key up, so a focused button
	// (a click on Next leaves it focused) does not also press itself.
	useShortcut(
		(event) => {
			if (event.key !== " " || isComposing(event) || hasModifier(event)) return;
			if (isTypingTarget(event.target)) return;
			event.preventDefault();
			if (!event.repeat) setAnswersShown((shown) => !shown);
			return true;
		},
		{ layer: "page" },
	);
	useShortcut(
		(event) => {
			if (event.key !== " " || isTypingTarget(event.target)) return;
			event.preventDefault();
			return true;
		},
		{ layer: "page", phase: "keyup" },
	);

	if (!card) return null;
	const number = (n: number) => n.toLocaleString(language);
	return (
		<section
			className="present"
			aria-label={t("cards.mode.present")}
			style={{ "--card-scale": cardScale(size) } as React.CSSProperties}
		>
			<div className="present-top">
				<label className="present-progress" htmlFor={`${id}-jump`}>
					{t("cards.present.card")}
					<input
						id={`${id}-jump`}
						className="present-jump"
						inputMode="numeric"
						autoComplete="off"
						size={String(total).length + 1}
						value={draft ?? String(at + 1)}
						disabled={total < 2}
						aria-describedby={`${id}-of`}
						onFocus={(event) => event.currentTarget.select()}
						onChange={(event) => {
							const text = event.target.value;
							setDraft(text);
							const position = parseCardNumber(text, total);
							if (position !== null) goTo(position);
						}}
						onBlur={() => setDraft(null)}
						onKeyDown={(event) => {
							if (event.key === "Enter") setDraft(null);
						}}
					/>
					<span id={`${id}-of`}>
						{t("cards.present.ofTotal", { total: number(total) })}
					</span>
				</label>
				<CardTextSize size={size} onChange={setSize} />
			</div>
			<m.button
				type="button"
				className="present-card"
				aria-expanded={answersShown}
				aria-controls={`${id}-answer`}
				onClick={() => setAnswersShown((shown) => !shown)}
				whileTap={lively ? { scale: 0.985 } : undefined}
			>
				<CardSwap
					cardKey={card.id}
					direction={direction}
					quick={scrubbing}
					className="present-face"
				>
					{card.deck.length > 0 && (
						<span className="present-folder">
							{deckKey(card.deck).split("::").join(" › ")}
						</span>
					)}
					<span className="present-front" lang="ja">
						{card.front}
					</span>
					<span id={`${id}-answer`} className="present-answer" aria-live="polite">
						<AnswerSwap shown={answersShown}>
							{answersShown ? (
								card.answers.length > 0 ? (
									<span lang="ja">{card.answers.join("  ·  ")}</span>
								) : (
									<span className="present-muted">
										{t("cards.present.noAnswer")}
									</span>
								)
							) : (
								<span className="present-muted">{t("cards.present.tap")}</span>
							)}
						</AnswerSwap>
					</span>
				</CardSwap>
			</m.button>
			{total > 1 && (
				<>
					<div className="present-nav">
						<Button type="button" variant="outline" onClick={() => go(-1)}>
							<ChevronLeft aria-hidden="true" size={18} />
							{t("cards.present.previous")}
						</Button>
						<Button type="button" variant="outline" onClick={() => go(1)}>
							{t("cards.present.next")}
							<ChevronRight aria-hidden="true" size={18} />
						</Button>
					</div>
					<div className="present-scrub">
						<Button
							type="button"
							variant="outline"
							size="icon"
							className="present-jump-button"
							aria-label={t("cards.present.back", { count: JUMP })}
							title={t("cards.present.back", { count: JUMP })}
							disabled={at === 0}
							onClick={() => go(-JUMP)}
						>
							<ChevronsLeft aria-hidden="true" size={20} />
						</Button>
						<input
							className="present-slider"
							type="range"
							min={1}
							max={total}
							step={1}
							value={at + 1}
							aria-label={t("cards.present.slider")}
							aria-valuetext={t("cards.present.label", {
								n: number(at + 1),
								total: number(total),
							})}
							onChange={(event) => goTo(Number(event.target.value) - 1)}
						/>
						<Button
							type="button"
							variant="outline"
							size="icon"
							className="present-jump-button"
							aria-label={t("cards.present.forward", { count: JUMP })}
							title={t("cards.present.forward", { count: JUMP })}
							disabled={at === total - 1}
							onClick={() => go(JUMP)}
						>
							<ChevronsRight aria-hidden="true" size={20} />
						</Button>
					</div>
				</>
			)}
			{hints && total > 1 && (
				<p className="text-hint present-keys">{tr("cards.present.keys")}</p>
			)}
		</section>
	);
}
