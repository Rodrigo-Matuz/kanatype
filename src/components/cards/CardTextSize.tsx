import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type CardSize, stepCardSize } from "@/lib/cards/textSize";

type Props = {
	size: CardSize;
	onChange: (size: CardSize) => void;
	/** Which text the buttons size: the cards' (default), the practice prompt or a typed text. */
	names?: "cards.size" | "practice.size" | "text.size";
};

/** Two buttons to make the text smaller or larger. */
export default function CardTextSize({ size, onChange, names = "cards.size" }: Props) {
	const { t } = useLanguage();
	// A press must not take the focus from the practice answer box; Tab still reaches the buttons.
	const keepFocus = (event: React.PointerEvent) => event.preventDefault();
	return (
		<fieldset className="card-size">
			<legend className="sr-only">{t(`${names}.label`)}</legend>
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="card-size-button"
				onPointerDown={keepFocus}
				aria-label={t(`${names}.smaller`)}
				title={t(`${names}.smaller`)}
				disabled={size === 0}
				onClick={() => onChange(stepCardSize(size, -1))}
			>
				<span aria-hidden="true" className="card-size-glyph card-size-small">
					A<Minus size={11} strokeWidth={3} />
				</span>
			</Button>
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="card-size-button"
				onPointerDown={keepFocus}
				aria-label={t(`${names}.larger`)}
				title={t(`${names}.larger`)}
				disabled={size === 4}
				onClick={() => onChange(stepCardSize(size, 1))}
			>
				<span aria-hidden="true" className="card-size-glyph card-size-large">
					A<Plus size={13} strokeWidth={3} />
				</span>
			</Button>
		</fieldset>
	);
}
