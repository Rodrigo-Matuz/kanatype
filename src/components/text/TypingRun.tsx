import { ArrowLeft } from "lucide-react";
import { type CSSProperties, useEffect, useRef, useState } from "react";
import CardTextSize from "@/components/cards/CardTextSize";
import TypeCaret from "@/components/text/TypeCaret";
import { Button } from "@/components/ui/button";
import { useKeyboardArea } from "@/hooks/ui/useKeyboardArea";
import { useKeyboardHints } from "@/hooks/ui/useKeyboardHints";
import { useLanguage } from "@/i18n/LanguageProvider";
import { textScale } from "@/lib/cards/textSize";
import { japaneseLang } from "@/lib/core/japanese";
import { textTypingSize, usePreference } from "@/lib/core/preferences";
import { isComposing } from "@/lib/core/shortcuts";
import { touchFirst } from "@/lib/platform/platform";
import {
	applyInput,
	beginTyping,
	cellStatus,
	createTyping,
	finishTyping,
	IDLE_GAP_MS,
	type TypingState,
} from "@/lib/textTyping/typing";

/** Milliseconds as `m:ss`, rounded to the nearest second; a negative value gives 0:00. */
export function formatDuration(ms: number): string {
	const total = Math.max(0, Math.round(ms / 1000));
	const minutes = Math.floor(total / 60);
	const seconds = total % 60;
	return `${minutes}:${String(seconds).padStart(2, "0")}`;
}

type Props = {
	passage: string;
	/** Called once, when the whole passage is typed correctly or the learner stops. */
	onFinish: (state: TypingState) => void;
	onRestart: () => void;
	/** Leaves the run; offered while the on-screen keyboard hides the rest of the page. */
	onBack?: () => void;
};

/**
 * The passage as one cell per character, and a field to type it in. The field is read only when
 * text is committed, not while an input method is still composing, so any Japanese input method
 * works the same way as a plain keyboard. Pasting and dropping text are refused, and the caret
 * stays at the end: the field is for typing forward and Backspace.
 */
export default function TypingRun({ passage, onFinish, onRestart, onBack }: Props) {
	const { t, tr } = useLanguage();
	const keyboardHints = useKeyboardHints();
	const [state, setState] = useState(() => createTyping(passage));
	const current = useRef(state);
	const field = useRef<HTMLTextAreaElement>(null);
	const target = useRef<HTMLDivElement>(null);
	// On a phone with the keyboard up, the run takes the visible part of the window, so the passage
	// and the field are both on screen (the page above would otherwise be left half cut off).
	const area = useKeyboardArea(touchFirst());
	const composing = useRef(false);
	const [size, setSize] = usePreference(textTypingSize);
	const finished = useRef(false);
	const [now, setNow] = useState(() => Date.now());

	const publish = (next: TypingState) => {
		if (next === current.current) return;
		current.current = next;
		setState(next);
		if (next.finishedAt !== null && !finished.current) {
			finished.current = true;
			onFinish(next);
		}
	};

	/** Reads the field. Never while composing: the field holds text that is not final yet. */
	const commit = () => {
		const element = field.current;
		if (!element || composing.current) return;
		publish(applyInput(current.current, element.value, Date.now()));
		// Show what the engine kept (extra characters are dropped, accents composed).
		const kept = current.current.typed.join("");
		if (element.value !== kept) {
			element.value = kept;
			element.setSelectionRange(kept.length, kept.length);
		}
	};

	useEffect(() => {
		field.current?.focus();
	}, []);

	useEffect(() => {
		const element = field.current;
		if (!element) return;
		// Pasted or dropped text would be typing nothing at all.
		const refuse = (event: InputEvent) => {
			if (/^insertFrom(Paste|Drop|Yank)|^insertReplacementText$/.test(event.inputType)) {
				event.preventDefault();
			}
		};
		element.addEventListener("beforeinput", refuse);
		return () => element.removeEventListener("beforeinput", refuse);
	}, []);

	// Keep the character to type next in view inside the passage box, with a line of context.
	// biome-ignore lint/correctness/useExhaustiveDependencies: follows the typed length and the box's size
	useEffect(() => {
		const box = target.current;
		const cell = box?.querySelector<HTMLElement>(".is-current");
		if (!box || !cell) return;
		const margin = cell.offsetHeight * 1.5;
		const bottom = cell.offsetTop + cell.offsetHeight + margin;
		if (cell.offsetTop - margin < box.scrollTop)
			box.scrollTop = Math.max(0, cell.offsetTop - margin);
		else if (bottom > box.scrollTop + box.clientHeight)
			box.scrollTop = bottom - box.clientHeight;
	}, [state.typed.length, area?.height, size]);

	const started = state.startedAt !== null;
	const running = started && state.finishedAt === null;
	useEffect(() => {
		if (!running) return;
		const id = setInterval(() => setNow(Date.now()), 500);
		return () => clearInterval(id);
	}, [running]);

	const gap = state.lastAt === null ? 0 : now - state.lastAt;
	const elapsed = state.activeMs + (gap <= IDLE_GAP_MS ? Math.max(0, gap) : 0);

	const stop = () => {
		if (!started) return;
		// Take what is in the field first, then end the run.
		const element = field.current;
		if (element && !composing.current) {
			publish(applyInput(current.current, element.value, Date.now()));
		}
		publish(finishTyping(current.current, Date.now()));
	};

	const stats = (
		<p className="text-run-stats">
			<span>
				{t("text.challenge.progress", {
					typed: state.typed.length,
					total: state.target.length,
				})}
			</span>
			<span>
				{t("text.challenge.time")} {formatDuration(elapsed)}
			</span>
		</p>
	);

	return (
		<div
			className={area ? "text-run is-keyboard" : "text-run"}
			style={
				{
					"--text-scale": textScale(size),
					...(area && { "--vv-top": `${area.top}px`, "--vv-h": `${area.height}px` }),
				} as CSSProperties
			}
		>
			{area && (
				<div className="text-run-top">
					{onBack && (
						<Button
							type="button"
							variant="outline"
							size="icon"
							aria-label={t("text.challenge.back")}
							title={t("text.challenge.back")}
							onMouseDown={(event) => event.preventDefault()}
							onClick={onBack}
						>
							<ArrowLeft aria-hidden="true" size={18} />
						</Button>
					)}
					{stats}
					<CardTextSize size={size} onChange={setSize} names="text.size" />
				</div>
			)}
			{!area && (
				<div className="text-run-size">
					<CardTextSize size={size} onChange={setSize} names="text.size" />
				</div>
			)}
			<div className="text-target" ref={target} lang={japaneseLang(passage)}>
				<TypeCaret box={target} typed={state.typed.length} size={size} />
				{state.target.map((char, index) => (
					<span
						// The passage never changes inside one run, so the index is the identity.
						// biome-ignore lint/suspicious/noArrayIndexKey: fixed positions in a fixed passage
						key={index}
						className={`text-cell is-${cellStatus(state, index)}${index === state.typed.length ? " is-current" : ""}`}
					>
						{char === "\n" ? "↵\n" : char}
					</span>
				))}
			</div>
			<span id="text-run-field-name" className="sr-only">
				{t("text.challenge.field")}
			</span>
			<textarea
				ref={field}
				className="text-field"
				rows={4}
				// The name is a separate element, so it keeps the page's language under lang="ja".
				aria-labelledby="text-run-field-name"
				lang={japaneseLang(passage)}
				aria-describedby="text-run-hint"
				autoCapitalize="off"
				autoCorrect="off"
				autoComplete="off"
				spellCheck={false}
				disabled={state.finishedAt !== null}
				onKeyDown={(event) => {
					if (isComposing(event.nativeEvent)) return;
					if ((event.ctrlKey || event.metaKey) && event.key === "Enter") {
						event.preventDefault();
						stop();
						return;
					}
					const typesSomething =
						(!event.ctrlKey &&
							!event.metaKey &&
							!event.altKey &&
							event.key.length === 1) ||
						event.key === "Backspace" ||
						event.key === "Enter";
					if (typesSomething) publish(beginTyping(current.current, Date.now()));
				}}
				onCompositionStart={() => {
					composing.current = true;
					publish(beginTyping(current.current, Date.now()));
				}}
				onCompositionEnd={() => {
					composing.current = false;
					commit();
				}}
				onInput={commit}
				onPaste={(event) => event.preventDefault()}
				onDrop={(event) => event.preventDefault()}
				onSelect={(event) => {
					// Typing goes forward: keep the caret at the end, so a click cannot move it.
					const element = event.currentTarget;
					const end = element.value.length;
					if (
						!composing.current &&
						(element.selectionStart !== end || element.selectionEnd !== end)
					) {
						element.setSelectionRange(end, end);
					}
				}}
			/>
			<p id="text-run-hint" className="text-hint">
				{tr("text.challenge.hint")}
				{keyboardHints && <span className="text-keys"> {tr("text.challenge.keys")}</span>}
			</p>
			<div className="text-run-bar">
				{!area && stats}
				<div className="text-actions">
					<Button
						type="button"
						variant="outline"
						onMouseDown={(event) => event.preventDefault()}
						onClick={onRestart}
					>
						{t("text.challenge.restart")}
					</Button>
					<Button
						type="button"
						variant="default"
						disabled={!started || state.finishedAt !== null}
						onMouseDown={(event) => event.preventDefault()}
						onClick={stop}
					>
						{t("text.challenge.finish")}
					</Button>
				</div>
			</div>
		</div>
	);
}
