import { ChevronDown } from "lucide-react";
import { type CSSProperties, useId, useState } from "react";
import { Collapse } from "@/components/motion/Collapse";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Hsl, hexToHsl, hslToHex } from "@/lib/appearance/hsl";
import { normalizeHex } from "@/lib/appearance/theme";

type Props = {
	/** What is being coloured, shown on the button that opens the picker. */
	label: string;
	/** The chosen colour, or undefined for the app's own. */
	value: string | undefined;
	defaultColor: string;
	presets: readonly string[];
	/** The colour as it is applied, when it had to be adjusted to stay readable. */
	applied: string;
	onChange: (color: string | undefined) => void;
	/** A full-width row that also says the colour code, for a column of pickers. */
	detailed?: boolean;
};

/**
 * One colour to choose: swatches, hue, saturation and lightness sliders and a hex field, built here
 * because the system colour picker does not open in the Android app.
 */
export default function ColorField({
	label,
	value,
	defaultColor,
	presets,
	applied,
	onChange,
	detailed = false,
}: Props) {
	const { t } = useLanguage();
	const panel = useId();
	const [open, setOpen] = useState(false);
	const shown = value ?? defaultColor;
	// The sliders keep their own numbers: a grey has no hue to read back from its hex.
	const [hsl, setHsl] = useState<Hsl>(() => hexToHsl(shown));
	const [text, setText] = useState(shown);
	const [from, setFrom] = useState(shown);
	if (from !== shown) {
		setFrom(shown);
		setText(shown);
		if (hslToHex(hsl) !== shown) setHsl(hexToHsl(shown));
	}
	const slide = (part: keyof Hsl, amount: number) => {
		const next = { ...hsl, [part]: amount };
		setHsl(next);
		onChange(hslToHex(next));
	};
	const slider = (part: keyof Hsl, max: number) => (
		<label className="color-slider" data-part={part}>
			<span>{t(`settings.appearance.${part}`)}</span>
			<input
				type="range"
				min={0}
				max={max}
				value={hsl[part]}
				aria-label={`${label}: ${t(`settings.appearance.${part}`)}`}
				onChange={(event) => slide(part, Number(event.target.value))}
			/>
		</label>
	);

	return (
		<div
			className="color-field"
			data-open={open || undefined}
			data-detailed={detailed || undefined}
		>
			<button
				type="button"
				className="color-trigger"
				aria-expanded={open}
				aria-controls={panel}
				onClick={() => setOpen(!open)}
			>
				<span className="color-chip" style={{ background: applied }} aria-hidden="true" />
				<span className="color-name">{label}</span>
				{detailed && <span className="color-code">{applied}</span>}
				{detailed && <ChevronDown className="color-chevron" aria-hidden="true" size={18} />}
			</button>
			<div className="color-drop">
				<Collapse id={panel} open={open}>
					<div
						className="color-panel"
						style={{ "--picked-hue": hsl.h, "--picked": shown } as CSSProperties}
					>
						<div className="color-presets">
							{presets.map((color) => (
								<button
									key={color}
									type="button"
									className="color-preset"
									style={{ background: color }}
									aria-label={`${label}: ${color}`}
									aria-pressed={shown === color}
									onClick={() =>
										onChange(color === defaultColor ? undefined : color)
									}
								/>
							))}
						</div>
						{slider("h", 360)}
						{slider("s", 100)}
						{slider("l", 100)}
						<div className="color-foot">
							<input
								className="text-input color-hex"
								aria-label={`${label}: ${t("settings.appearance.hex")}`}
								value={text}
								spellCheck={false}
								autoComplete="off"
								maxLength={7}
								onChange={(event) => {
									setText(event.target.value);
									const color = normalizeHex(event.target.value);
									// Three digits are a step on the way to six while typing.
									if (color && event.target.value.replace("#", "").length === 6) {
										onChange(color);
									}
								}}
							/>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={value === undefined}
								onClick={() => onChange(undefined)}
							>
								{t("settings.appearance.default")}
							</Button>
						</div>
						{value !== undefined && applied !== value && (
							<output className="text-hint">
								{t("settings.appearance.adjusted")}
							</output>
						)}
					</div>
				</Collapse>
			</div>
		</div>
	);
}
