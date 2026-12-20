import { Sparkles, X } from "lucide-react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/i18n/LanguageProvider";
import { plusNoticeClosed, usePreference } from "@/lib/core/preferences";
import { capabilities } from "@/lib/platform/platform";
import packageJson from "../../../package.json";

/**
 * A slim notice at the top of Settings and Results that leads to the KanaType Plus page. It says
 * "coming", never "available", and can be closed until the next version of the app.
 */
export default function PlusBanner() {
	const { t } = useLanguage();
	const [closedFor, setClosedFor] = usePreference(plusNoticeClosed);
	if (!capabilities().plusPreview || closedFor === packageJson.version) return null;
	return (
		<aside className="plus-banner" aria-label={t("plus.banner.label")}>
			<Link to="/settings/plus" className="plus-banner-link">
				<Sparkles aria-hidden="true" size={18} />
				<span className="plus-banner-text">{t("plus.banner.text")}</span>
				<span className="plus-banner-action">{t("plus.banner.action")}</span>
			</Link>
			<button
				type="button"
				className="plus-banner-close"
				aria-label={t("plus.banner.close")}
				title={t("plus.banner.close")}
				onClick={() => setClosedFor(packageJson.version)}
			>
				<X aria-hidden="true" size={18} />
			</button>
		</aside>
	);
}
