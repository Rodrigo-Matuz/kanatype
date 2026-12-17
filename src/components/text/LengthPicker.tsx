import { ChevronsLeft, ChevronsRight } from "lucide-react";
import { useId, useState } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	LENGTH_MAX,
	LENGTH_MIN,
	LENGTH_STOPS,
	lengthWarning,
	nearestStop,
	parseLength,
	stepLength,
} from "@/lib/textTyping/aiPrompt";

type Props = { value: number; onChange: (length: number) => void };

/**
 * How long the text should be: a bar from 50 to 10,000 characters and a box for an exact number.
 * The arrow keys move the bar one stop; Page Up and Page Down (and the buttons either side) move
 * the same distance wherever the value is, 100 characters up to 1,000 and 500 above it; Home and
 * End go to the ends. The longer the text, the plainer the note
 * that an AI may not manage it.
 */
export default function LengthPicker({ value, onChange }: Props) {
	const { language, t } = useLanguage();
	const id = useId();
	const [draft, setDraft] = useState<string | null>(null);
	const number = (n: number) => n.toLocaleString(language);
	const at = nearestStop(value);
	const last = LENGTH_STOPS.length - 1;
	const go = (direction: 1 | -1) => onChange(stepLength(value, direction));
	const warning = lengthWarning(value);

	return (
		<div className="length-picker">
			<div className="length-top">
				<label className="text-label" htmlFor={`${id}-number`}>
					{t("text.ai.length.label")}
				</label>
				<span className="length-box">
					<input
						id={`${id}-number`}
						className="present-jump length-number"
						inputMode="numeric"
						autoComplete="off"
						size={String(LENGTH_MAX).length + 2}
						value={draft ?? number(value)}
						aria-describedby={`${id}-range ${id}-warning`}
						onFocus={(event) => {
							setDraft(String(value));
							event.currentTarget.select();
						}}
						onChange={(event) => {
							const text = event.target.value;
							setDraft(text);
							const length = parseLength(text);
							if (length !== null) onChange(length);
						}}
						onBlur={() => setDraft(null)}
						onKeyDown={(event) => {
							if (event.key === "Enter") setDraft(null);
						}}
					/>
					<span>{t("text.ai.length.unit")}</span>
				</span>
			</div>
			<div className="present-scrub">
				<Button
					type="button"
					variant="outline"
					size="icon"
					className="present-jump-button"
					aria-label={t("text.ai.length.shorter")}
					title={t("text.ai.length.shorter")}
					disabled={value <= LENGTH_MIN}
					onClick={() => go(-1)}
				>
					<ChevronsLeft aria-hidden="true" size={20} />
				</Button>
				<input
					id={`${id}-range`}
					className="present-slider"
					type="range"
					min={0}
					max={last}
					step={1}
					value={at}
					aria-label={t("text.ai.length.slider")}
					aria-valuetext={t("text.ai.length.valuetext", { count: number(value) })}
					onChange={(event) => onChange(LENGTH_STOPS[Number(event.target.value)])}
					onKeyDown={(event) => {
						// The browser's own Page keys move a different distance; the cards use ten.
						if (event.key !== "PageUp" && event.key !== "PageDown") return;
						event.preventDefault();
						go(event.key === "PageUp" ? 1 : -1);
					}}
				/>
				<Button
					type="button"
					variant="outline"
					size="icon"
					className="present-jump-button"
					aria-label={t("text.ai.length.longer")}
					title={t("text.ai.length.longer")}
					disabled={value >= LENGTH_MAX}
					onClick={() => go(1)}
				>
					<ChevronsRight aria-hidden="true" size={20} />
				</Button>
			</div>
			<p
				id={`${id}-warning`}
				className="text-hint length-warning"
				data-warning={warning}
				aria-live="polite"
			>
				{warning === "none" ? t("text.ai.length.note", { count: number(value) }) : null}
				{warning === "short" ? t("text.ai.length.warnShort") : null}
				{warning === "several" ? t("text.ai.length.warnSeveral") : null}
			</p>
		</div>
	);
}

export { LENGTH_MAX, LENGTH_MIN };
