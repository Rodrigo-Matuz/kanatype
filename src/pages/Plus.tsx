import { useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import InterestDialog from "@/components/plus/InterestDialog";
import { ScrollToTop } from "@/components/ScrollToTop";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { openExternal } from "@/lib/openExternal";
import { capabilities } from "@/lib/platform";
import { PLUS_FEATURES } from "@/lib/plus/contact";

const REPO = "https://github.com/Rodrigo-Matuz/kanatype";
const KOFI = "https://ko-fi.com/matuz";

/**
 * What KanaType Plus may become. Nothing is for sale here: no prices, no sign-up, nothing
 * collected. The only action is a prepared email the learner sends from their own mail app.
 */
export default function PlusPage() {
	const { t } = useLanguage();
	const [asking, setAsking] = useState(false);
	const caps = capabilities();
	const preview = caps.plusPreview;

	return (
		<div className="app-shell settings-shell">
			<Header mode="settings" />
			<main className="settings-main plus-main">
				<p>
					<Link to="/settings">{t("plus.back")}</Link>
				</p>
				<div className="settings-intro">
					<p className="eyebrow">{t("plus.eyebrow")}</p>
					<h1>{t("plus.title")}</h1>
					<p>{t("plus.intro")}</p>
				</div>

				{preview && (
					<>
						<section className="plus-block" aria-labelledby="plus-free">
							<h2 id="plus-free">{t("plus.free.title")}</h2>
							<p>{t("plus.free.text")}</p>
						</section>

						<section className="plus-block" aria-labelledby="plus-planned">
							<h2 id="plus-planned">{t("plus.planned.title")}</h2>
							<p className="text-hint">{t("plus.planned.note")}</p>
							<ul className="plus-features">
								{PLUS_FEATURES.map((feature) => (
									<li key={feature}>
										<strong>{t(`plus.feature.${feature}.title`)}</strong>
										<span>{t(`plus.feature.${feature}.text`)}</span>
									</li>
								))}
							</ul>
						</section>

						<section className="plus-block" aria-labelledby="plus-goals">
							<h2 id="plus-goals">{t("plus.goals.title")}</h2>
							<p>{t("plus.goals.stores")}</p>
						</section>

						<section className="plus-block" aria-labelledby="plus-interest">
							<h2 id="plus-interest">{t("plus.interest.title")}</h2>
							<p>{t("plus.interest.text")}</p>
							<div className="plus-buttons">
								<Button
									type="button"
									variant="default"
									onClick={() => setAsking(true)}
								>
									{t("plus.interest.action")}
								</Button>
							</div>
						</section>

						<section className="plus-block" aria-labelledby="plus-help">
							<h2 id="plus-help">{t("plus.help.title")}</h2>
							<p>{t("plus.help.text")}</p>
							<div className="plus-buttons">
								<Button
									type="button"
									variant="outline"
									onClick={() => void openExternal(`${REPO}/issues`)}
								>
									{t("plus.help.ideas")}
								</Button>
								{caps.donations && (
									<Button
										type="button"
										variant="outline"
										onClick={() => void openExternal(KOFI)}
									>
										{t("settings.about.support.action")}
									</Button>
								)}
							</div>
						</section>
					</>
				)}
			</main>
			<ScrollToTop />
			{asking && <InterestDialog onClose={() => setAsking(false)} />}
		</div>
	);
}
