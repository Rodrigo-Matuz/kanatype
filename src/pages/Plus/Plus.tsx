import {
	Bot,
	Cloud,
	GraduationCap,
	Heart,
	History,
	Languages,
	Layers,
	LayoutDashboard,
	Lightbulb,
	Mail,
	Package,
	ShieldCheck,
	Smartphone,
	Target,
	Users,
} from "lucide-react";
import { type ReactNode, useId, useState } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import InterestDialog from "@/components/plus/InterestDialog";
import { Group, Setting } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { useLanguage } from "@/i18n/LanguageProvider";
import { openExternal } from "@/lib/platform/openExternal";
import { capabilities } from "@/lib/platform/platform";
import { PLUS_FEATURES, type PlusFeature } from "@/lib/plus/contact";

const REPO = "https://github.com/Rodrigo-Matuz/kanatype";
const KOFI = "https://ko-fi.com/matuz";

const FEATURE_ICONS: Record<PlusFeature, ReactNode> = {
	sync: <Cloud aria-hidden="true" size={20} />,
	dashboard: <LayoutDashboard aria-hidden="true" size={20} />,
	history: <History aria-hidden="true" size={20} />,
	coach: <Bot aria-hidden="true" size={20} />,
	benchmarks: <Users aria-hidden="true" size={20} />,
	packs: <Package aria-hidden="true" size={20} />,
	tutor: <GraduationCap aria-hidden="true" size={20} />,
	language: <Languages aria-hidden="true" size={20} />,
};

/** A row with a round icon, a title and one line of text. */
function Row({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
	return (
		<li className="plus-row">
			<span className="plus-icon">{icon}</span>
			<div className="plus-row-copy">
				<h3>{title}</h3>
				<p>{text}</p>
			</div>
		</li>
	);
}

/**
 * What KanaType Plus may become. Nothing is for sale here: no prices, no sign-up, nothing
 * collected. The only action is a prepared email the learner sends from their own mail app.
 */
export default function PlusPage() {
	const { t } = useLanguage();
	const [asking, setAsking] = useState(false);
	const caps = capabilities();
	const preview = caps.plusPreview;
	const id = useId();
	const ids = (name: string) => ({
		titleId: `${id}-${name}`,
		descriptionId: `${id}-${name}-text`,
	});

	return (
		<div className="app-shell settings-shell">
			<Header mode="settings" />
			<PageMain className="settings-main plus-main">
				<p className="plus-back">
					<Link to="/settings">{t("plus.back")}</Link>
				</p>
				<div className="settings-intro plus-hero">
					<p className="eyebrow">{t("plus.eyebrow")}</p>
					<Headline>{t("plus.title")}</Headline>
					<p>{t("plus.intro")}</p>
				</div>

				{preview && (
					<div className="settings-content">
						<Group
							id="plus-free"
							title={t("plus.free.title")}
							description={t("plus.free.note")}
						>
							<ul className="plus-rows">
								<Row
									icon={<Target aria-hidden="true" size={20} />}
									title={t("plus.free.practice.title")}
									text={t("plus.free.practice.text")}
								/>
								<Row
									icon={<Layers aria-hidden="true" size={20} />}
									title={t("plus.free.cards.title")}
									text={t("plus.free.cards.text")}
								/>
								<Row
									icon={<ShieldCheck aria-hidden="true" size={20} />}
									title={t("plus.free.data.title")}
									text={t("plus.free.data.text")}
								/>
							</ul>
						</Group>

						<Group
							id="plus-planned"
							title={t("plus.planned.title")}
							description={t("plus.planned.note")}
						>
							<ul className="plus-rows">
								{PLUS_FEATURES.map((feature) => (
									<Row
										key={feature}
										icon={FEATURE_ICONS[feature]}
										title={t(`plus.feature.${feature}.title`)}
										text={t(`plus.feature.${feature}.text`)}
									/>
								))}
							</ul>
						</Group>

						<Group
							id="plus-goals"
							title={t("plus.goals.title")}
							description={t("plus.goals.note")}
						>
							<ul className="plus-rows">
								<Row
									icon={<Smartphone aria-hidden="true" size={20} />}
									title={t("plus.goals.stores.title")}
									text={t("plus.goals.stores.text")}
								/>
							</ul>
						</Group>

						<Group
							id="plus-interest"
							title={t("plus.interest.title")}
							description={t("plus.interest.note")}
						>
							<Setting
								title={t("plus.interest.rowTitle")}
								description={<p>{t("plus.interest.text")}</p>}
								{...ids("interest")}
							>
								<Button
									type="button"
									variant="default"
									onClick={() => setAsking(true)}
								>
									<Mail aria-hidden="true" size={16} />
									{t("plus.interest.action")}
								</Button>
							</Setting>
							<Setting
								title={t("plus.help.title")}
								description={<p>{t("plus.help.text")}</p>}
								{...ids("help")}
							>
								<div className="setting-actions">
									<Button
										type="button"
										variant="outline"
										onClick={() => void openExternal(`${REPO}/issues`)}
									>
										<Lightbulb aria-hidden="true" size={16} />
										{t("plus.help.ideas")}
									</Button>
									{caps.donations && (
										<Button
											type="button"
											variant="outline"
											onClick={() => void openExternal(KOFI)}
										>
											<Heart aria-hidden="true" size={16} />
											{t("settings.about.support.action")}
										</Button>
									)}
								</div>
							</Setting>
						</Group>
					</div>
				)}
			</PageMain>
			<ScrollToTop />
			{asking && <InterestDialog onClose={() => setAsking(false)} />}
		</div>
	);
}
