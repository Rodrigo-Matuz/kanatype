import { ArrowLeft } from "lucide-react";
import { useLocation, useNavigate } from "react-router-dom";
import Header from "@/components/layout/Header";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";

/**
 * Where "go back" leads: one step back when the app has history to go back to, otherwise
 * (a bad address opened directly) the start of the app. A router's first location has the key
 * "default"; leaving it would send the reader out of the app.
 */
export function backTarget(locationKey: string): -1 | "/" {
	return locationKey === "default" ? "/" : -1;
}

/** Shown for any address the app does not know (mostly the browser build; also a safety net). */
export default function NotFoundPage() {
	const { t } = useLanguage();
	const navigate = useNavigate();
	const location = useLocation();

	return (
		<div className="app-shell notfound-shell">
			<Header mode="notfound" />
			<PageMain className="notfound-main">
				<p className="eyebrow">{t("notFound.eyebrow")}</p>
				<div className="notfound-mark" aria-hidden="true">
					<span>4</span>
					<span className="notfound-sun" />
					<span>4</span>
				</div>
				<Headline>{t("notFound.title")}</Headline>
				<p className="notfound-ja" lang="ja">
					{t("notFound.ja")}
				</p>
				<p className="notfound-ja-note" lang="ja">
					{t("notFound.jaNote")}
				</p>
				<p className="notfound-text">{t("notFound.description")}</p>
				<div className="notfound-actions">
					<Button
						type="button"
						onClick={() => {
							const target = backTarget(location.key);
							if (target === "/") navigate("/", { replace: true });
							else navigate(target);
						}}
					>
						<ArrowLeft aria-hidden="true" size={16} />
						{t("notFound.back")}
					</Button>
				</div>
			</PageMain>
		</div>
	);
}
