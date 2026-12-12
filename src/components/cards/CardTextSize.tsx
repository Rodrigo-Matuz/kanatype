import { Minus, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type CardSize, stepCardSize } from "@/lib/cards/textSize";

type Props = { size: CardSize; onChange: (size: CardSize) => void };

/** Two buttons to make the card text smaller or larger. */
export default function CardTextSize({ size, onChange }: Props) {
	const { t } = useLanguage();
	return (
		<fieldset className="card-size">
			<legend className="sr-only">{t("cards.size.label")}</legend>
			<Button
				type="button"
				variant="outline"
				size="sm"
				className="card-size-button"
				aria-label={t("cards.size.smaller")}
				title={t("cards.size.smaller")}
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
				aria-label={t("cards.size.larger")}
				title={t("cards.size.larger")}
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
