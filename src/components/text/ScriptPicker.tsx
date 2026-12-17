import { Square, SquareCheck } from "lucide-react";
import { useId } from "react";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import {
	isLastScript,
	needsGrammarKana,
	SCRIPT_NAMES,
	type ScriptName,
	type Scripts,
	toggleScript,
} from "@/lib/textTyping/aiPrompt";

type Props = { value: Scripts; onChange: (scripts: Scripts) => void };

/**
 * Which characters the AI may use: Hiragana, Katakana and Kanji, each on or off, in any mix. The
 * last one that is on cannot be turned off. Each button says whether it is on by its icon as well
 * as its colour.
 */
export default function ScriptPicker({ value, onChange }: Props) {
	const { t } = useLanguage();
	const id = useId();
	return (
		<fieldset className="script-picker">
			<legend className="text-label">{t("text.ai.scripts.legend")}</legend>
			<div className="script-options">
				{SCRIPT_NAMES.map((name: ScriptName) => {
					const on = value[name];
					const last = isLastScript(value, name);
					return (
						<Button
							key={name}
							type="button"
							variant={on ? "default" : "outline"}
							aria-pressed={on}
							aria-disabled={last || undefined}
							aria-describedby={last ? `${id}-last` : undefined}
							title={last ? t("text.ai.scripts.last") : undefined}
							onClick={() => onChange(toggleScript(value, name))}
						>
							{on ? (
								<SquareCheck aria-hidden="true" size={18} />
							) : (
								<Square aria-hidden="true" size={18} />
							)}
							{t(`text.ai.scripts.${name}`)}
						</Button>
					);
				})}
			</div>
			<span id={`${id}-last`} className="sr-only">
				{t("text.ai.scripts.last")}
			</span>
			{needsGrammarKana(value) && <p className="text-hint">{t("text.ai.scripts.hint")}</p>}
		</fieldset>
	);
}
