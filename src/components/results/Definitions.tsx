import { useLanguage } from "@/i18n/LanguageProvider";
import { MIN_SAMPLE } from "@/lib/results/stats";

const TERMS = [
	"answer",
	"accuracy",
	"time",
	"speed",
	"session",
	"sessionFacts",
	"streak",
	"ranking",
	"cards",
	"insights",
	"history",
] as const;

/** Exactly how each number is worked out, so none of them has to be taken on trust. */
export default function Definitions() {
	const { t } = useLanguage();
	return (
		<details className="results-defs">
			<summary>{t("results.defs.title")}</summary>
			<dl>
				{TERMS.map((term) => (
					<div key={term}>
						<dt>{t(`results.defs.${term}.term`)}</dt>
						<dd>{t(`results.defs.${term}.text`, { min: MIN_SAMPLE })}</dd>
					</div>
				))}
			</dl>
		</details>
	);
}
