import { isTauri } from "@tauri-apps/api/core";
import { ExternalLink, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { useTheme } from "next-themes";
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import ContactDialog from "@/components/contact/ContactDialog";
import Header from "@/components/layout/Header";
import { ScrollToTop } from "@/components/layout/ScrollToTop";
import McpSettings from "@/components/mcp/McpSettings";
import { Headline } from "@/components/motion/Headline";
import { PageMain } from "@/components/motion/PageMain";
import { useThemeChange } from "@/components/motion/useThemeChange";
import PlusBanner from "@/components/plus/PlusBanner";
import AppearanceSettings from "@/components/settings/AppearanceSettings";
import { Group, SectionNav, Setting, SettingSwitch, section } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import RichText from "@/components/ui/rich-text";
import { SegmentedControl } from "@/components/ui/segmented";
import { Toast, useToast } from "@/components/ui/toast";
import { useLandOnUpdate } from "@/components/update/landOnUpdate";
import UpdateBanner from "@/components/update/UpdateBanner";
import { useUpdate } from "@/components/update/UpdateProvider";
import { useZoomRequest } from "@/hooks/ui/useZoom";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Language, languageName, languages } from "@/i18n/translation";
import type { ContactTopic } from "@/lib/contact/message";
import {
	adaptiveMode,
	autoUpdateCheck,
	discordMode,
	discordStatus,
	discordStreak,
	keyboardHints,
	motionLevel,
	recordHistory,
	showStreak,
	startPage,
	usePreference,
	windowButtons as windowButtonsPreference,
	zoomFactorsDev,
} from "@/lib/core/preferences";
import { parseStartPage, START_PAGES } from "@/lib/core/startPage";
import { parseFactors, percentLabel, ZOOM_LEVELS } from "@/lib/layout/zoom";
import { MOTION_LEVELS, parseMotionLevel } from "@/lib/motion/level";
import { openExternal } from "@/lib/platform/openExternal";
import { capabilities, touchFirst } from "@/lib/platform/platform";
import { useDatabaseStatus } from "@/lib/storage/database";
import packageJson from "../../../package.json";

const REPO = "https://github.com/Rodrigo-Matuz/kanatype";
const aboutLinks = [
	{ name: "github", url: REPO },
	{ name: "issues", url: `${REPO}/issues` },
	{ name: "sources", url: `${REPO}/blob/main/docs/DATA_SOURCES.md` },
	{ name: "support", url: "https://ko-fi.com/matuz" },
] as const;

/** An external link styled as a button; opens in the system browser. */
function LinkButton({
	url,
	label,
	describedBy,
}: {
	url: string;
	label: string;
	describedBy: string;
}) {
	return (
		<a
			className="setting-link"
			href={url}
			target="_blank"
			rel="noopener noreferrer"
			aria-describedby={describedBy}
			onClick={(event) => {
				event.preventDefault();
				void openExternal(url);
			}}
		>
			{label}
			<ExternalLink aria-hidden="true" size={16} />
		</a>
	);
}

/**
 * The settings page: groups for general, practice (not on touch-first devices), data, AI
 * assistants, desktop and about, with the last three shown only where the build supports them, and
 * a navigation list that scrolls to each group.
 */
export default function SettingsPage() {
	const { language, setLanguage, t, tr } = useLanguage();
	const { theme } = useTheme();
	const setTheme = useThemeChange();
	const { updater, state } = useUpdate();
	useLandOnUpdate("settings-about");
	const [autoCheck, setAutoCheck] = usePreference(autoUpdateCheck);
	const [hintsWanted, setHintsWanted] = usePreference(keyboardHints);
	const [recording, setRecording] = usePreference(recordHistory);
	const [streak, setStreak] = usePreference(showStreak);
	const [start, setStart] = usePreference(startPage);
	const [motion, setMotion] = usePreference(motionLevel);
	const [adaptive, setAdaptive] = usePreference(adaptiveMode);
	const [discord, setDiscord] = usePreference(discordStatus);
	const [discordShowMode, setDiscordShowMode] = usePreference(discordMode);
	const [discordShowStreak, setDiscordShowStreak] = usePreference(discordStreak);
	const database = useDatabaseStatus();
	const [windowButtons, setWindowButtons] = usePreference(windowButtonsPreference);
	const { toast, show } = useToast();
	const [contact, setContact] = useState<ContactTopic | null>(null);
	const zoom = useZoomRequest(show);
	const [devFactors, setDevFactors] = usePreference(zoomFactorsDev);
	const id = useId();
	const ids = (name: string) => ({
		titleId: `${id}-${name}`,
		descriptionId: `${id}-${name}-text`,
	});

	const caps = capabilities();
	const hasKeyboard = !touchFirst();
	const showDesktop = caps.zoom || caps.windowControls || caps.discord;
	const sections = [
		section("settings-general", "settings.group.general.title"),
		section("settings-appearance", "settings.group.appearance.title"),
		section("settings-practice", "settings.group.practice.title"),
		section("settings-data", "settings.group.data.title"),
		...(caps.mcp ? [section("settings-ai", "settings.group.ai.title")] : []),
		...(showDesktop ? [section("settings-desktop", "settings.group.desktop.title")] : []),
		section("settings-about", "settings.about.title"),
	];

	const updateStatus =
		state.status === "checking"
			? t("settings.version.checking")
			: state.status === "current"
				? t("settings.version.current")
				: state.status === "unreachable"
					? t("settings.version.unreachable")
					: null;

	return (
		<div className="app-shell settings-shell">
			<PlusBanner />
			<Header mode="settings" />
			<PageMain className="settings-main">
				<div className="settings-intro">
					<p className="eyebrow">{t("settings.eyebrow")}</p>
					<Headline>{t("settings.title")}</Headline>
					<p>{t("settings.intro")}</p>
				</div>

				<div className="settings-layout">
					<SectionNav sections={sections} />
					<div className="settings-content">
						<Group
							id="settings-general"
							title={t("settings.group.general.title")}
							description={t("settings.group.general.description")}
						>
							<Setting
								title={t("settings.language.title")}
								description={<p>{t("settings.language.description")}</p>}
								{...ids("language")}
							>
								<div className="setting-stack">
									<select
										className="setting-select"
										value={language}
										aria-labelledby={`${id}-language`}
										aria-describedby={`${id}-language-text`}
										onChange={(event) =>
											setLanguage(event.target.value as Language)
										}
									>
										{languages.map((code) => (
											<option key={code} value={code} lang={code}>
												{languageName(code)}
											</option>
										))}
									</select>
									<button
										type="button"
										className="text-link setting-ask"
										onClick={() => setContact("language")}
									>
										{t("settings.language.ask")}
									</button>
								</div>
							</Setting>

							<Setting
								title={t("settings.startPage.title")}
								description={<p>{t("settings.startPage.description")}</p>}
								{...ids("start")}
							>
								<select
									className="setting-select"
									value={start}
									aria-labelledby={`${id}-start`}
									aria-describedby={`${id}-start-text`}
									onChange={(event) =>
										setStart(parseStartPage(event.target.value))
									}
								>
									{START_PAGES.map((page) => (
										<option key={page.path} value={page.path}>
											{t(page.label)}
										</option>
									))}
								</select>
							</Setting>

							<Setting
								title={t("settings.theme.title")}
								description={<p>{t("settings.theme.description")}</p>}
								{...ids("theme")}
							>
								<SegmentedControl
									className="setting-segmented"
									legend={t("settings.theme.title")}
									legendClassName="sr-only"
									value={(theme ?? "system") as "light" | "dark" | "system"}
									onChange={setTheme}
									options={[
										{ value: "light", label: t("settings.theme.light") },
										{ value: "dark", label: t("settings.theme.dark") },
										{ value: "system", label: t("settings.theme.system") },
									]}
								/>
							</Setting>

							<Setting
								title={t("settings.motion.title")}
								description={<p>{t("settings.motion.description")}</p>}
								info={<RichText markdown={t("settings.motion.info")} />}
								{...ids("motion")}
							>
								<select
									className="setting-select"
									value={motion}
									aria-labelledby={`${id}-motion`}
									aria-describedby={`${id}-motion-text`}
									onChange={(event) =>
										setMotion(parseMotionLevel(event.target.value, false))
									}
								>
									{MOTION_LEVELS.map((level) => (
										<option key={level} value={level}>
											{t(`settings.motion.${level}`)}
										</option>
									))}
								</select>
							</Setting>
						</Group>

						<AppearanceSettings />

						<Group
							id="settings-practice"
							title={t("settings.group.practice.title")}
							description={t("settings.group.practice.description")}
						>
							<Setting
								title={t("settings.adaptive.title")}
								description={<p>{t("settings.adaptive.description")}</p>}
								info={<RichText markdown={t("settings.adaptive.info")} />}
								{...ids("adaptive")}
							>
								<select
									className="setting-select"
									value={adaptive}
									aria-labelledby={`${id}-adaptive`}
									aria-describedby={`${id}-adaptive-text`}
									onChange={(event) =>
										setAdaptive(
											event.target.value === "aggressive"
												? "aggressive"
												: "normal",
										)
									}
								>
									<option value="normal">{t("settings.adaptive.normal")}</option>
									<option value="aggressive">
										{t("settings.adaptive.aggressive")}
									</option>
								</select>
							</Setting>

							{hasKeyboard && (
								<Setting
									title={t("settings.keyboardHints.title")}
									description={<p>{tr("settings.keyboardHints.description")}</p>}
									info={<p>{tr("settings.keyboardHints.info")}</p>}
									{...ids("hints")}
								>
									<SettingSwitch
										checked={hintsWanted}
										onChange={setHintsWanted}
										{...ids("hints")}
									/>
								</Setting>
							)}
						</Group>

						<Group
							id="settings-data"
							title={t("settings.group.data.title")}
							description={t("settings.group.data.description")}
						>
							<Setting
								title={t("settings.history.title")}
								description={
									<>
										<p>{t("settings.history.description")}</p>
										{!capabilities().history && (
											<p>{t("settings.history.browser")}</p>
										)}
										{capabilities().history &&
											recording &&
											database.state === "unavailable" && (
												<output>
													{t("settings.history.unavailable")}{" "}
													<Link to="/settings/data">
														{t("settings.history.details")}
													</Link>
												</output>
											)}
									</>
								}
								info={<RichText markdown={t("settings.history.info")} />}
								{...ids("history")}
							>
								{capabilities().history && (
									<SettingSwitch
										checked={recording}
										onChange={setRecording}
										{...ids("history")}
									/>
								)}
							</Setting>

							{capabilities().history && (
								<Setting
									title={t("settings.streak.title")}
									description={<p>{t("settings.streak.description")}</p>}
									info={<RichText markdown={t("settings.streak.info")} />}
									{...ids("streak")}
								>
									<SettingSwitch
										checked={streak}
										onChange={setStreak}
										{...ids("streak")}
									/>
								</Setting>
							)}

							<Setting
								title={t("settings.data.title")}
								description={<p>{t("settings.data.description")}</p>}
								{...ids("data")}
							>
								<Link
									className="setting-link"
									to="/settings/data"
									aria-describedby={`${id}-data-text`}
								>
									{t("settings.data.action")}
									<ShieldCheck aria-hidden="true" size={16} />
								</Link>
							</Setting>
						</Group>

						{caps.mcp && <McpSettings notify={show} />}

						{showDesktop && (
							<Group
								id="settings-desktop"
								title={t("settings.group.desktop.title")}
								description={t("settings.group.desktop.description")}
							>
								{capabilities().zoom && (
									<Setting
										title={t("settings.zoom.title")}
										description={
											<>
												<p>{t("settings.zoom.description")}</p>{" "}
											</>
										}
										info={
											<>
												{" "}
												<p>{tr("settings.zoom.info")}</p>{" "}
												{import.meta.env.DEV && (
													<p>{t("settings.zoom.dev")}</p>
												)}{" "}
											</>
										}
										{...ids("zoom")}
									>
										<div className="setting-actions">
											<SegmentedControl
												className="setting-segmented"
												legend={t("settings.zoom.title")}
												legendClassName="sr-only"
												value={zoom.level}
												onChange={zoom.request}
												options={ZOOM_LEVELS.map((level) => ({
													value: level,
													label: percentLabel(level, zoom.factors),
												}))}
											/>
											{import.meta.env.DEV && (
												<input
													className="setting-text"
													aria-label={t("settings.zoom.dev")}
													defaultValue={(devFactors ?? zoom.factors).join(
														", ",
													)}
													onBlur={(event) => {
														const parsed = parseFactors(
															event.target.value
																.split(/[ ,]+/)
																.filter(Boolean)
																.map(Number),
														);
														setDevFactors(parsed);
													}}
												/>
											)}
										</div>
									</Setting>
								)}

								{capabilities().windowControls && (
									<Setting
										title={t("settings.window.title")}
										description={<p>{tr("settings.window.description")}</p>}
										info={<p>{tr("settings.window.info")}</p>}
										{...ids("window")}
									>
										<SettingSwitch
											checked={windowButtons}
											onChange={setWindowButtons}
											{...ids("window")}
										/>
									</Setting>
								)}

								{capabilities().discord && (
									<Setting
										title={t("settings.discord.title")}
										description={<p>{t("settings.discord.description")}</p>}
										info={<RichText markdown={t("settings.discord.info")} />}
										{...ids("discord")}
									>
										<SettingSwitch
											checked={discord}
											onChange={setDiscord}
											{...ids("discord")}
										/>
									</Setting>
								)}

								{capabilities().discord && discord && (
									<Setting
										nested
										title={t("settings.discordMode.title")}
										description={<p>{t("settings.discordMode.description")}</p>}
										{...ids("discordmode")}
									>
										<SettingSwitch
											checked={discordShowMode}
											onChange={setDiscordShowMode}
											{...ids("discordmode")}
										/>
									</Setting>
								)}

								{capabilities().discord && discord && (
									<Setting
										nested
										title={t("settings.discordStreak.title")}
										description={
											<p>{t("settings.discordStreak.description")}</p>
										}
										{...ids("discordstreak")}
									>
										<SettingSwitch
											checked={discordShowStreak}
											onChange={setDiscordShowStreak}
											{...ids("discordstreak")}
										/>
									</Setting>
								)}
							</Group>
						)}

						<Group
							id="settings-about"
							title={t("settings.about.title")}
							description={t("settings.group.about.description")}
						>
							<Setting
								title={t("settings.version.title")}
								description={
									<>
										<p>
											{t("settings.version.description", {
												version: packageJson.version,
											})}
										</p>
										{updateStatus && <p>{updateStatus}</p>}
										{!isTauri() && <p>{t("settings.version.web")}</p>}
										{updater && <p>{t("settings.updates.description")}</p>}
									</>
								}
								info={
									updater ? (
										<RichText markdown={t("settings.updates.info")} />
									) : undefined
								}
								extra={
									<>
										<UpdateBanner notify={show} />
										{updater && (
											<div className="setting-actions">
												<Button
													type="button"
													variant="outline"
													disabled={state.status === "checking"}
													aria-describedby={`${id}-version-text`}
													onClick={() => void updater.check()}
												>
													{t("settings.updates.check")}
												</Button>
											</div>
										)}
									</>
								}
								{...ids("version")}
							>
								{updater && (
									<SettingSwitch
										checked={autoCheck}
										onChange={setAutoCheck}
										label={t("settings.updates.title")}
										descriptionId={`${id}-version-text`}
									/>
								)}
							</Setting>

							{caps.plusPreview && (
								<Setting
									title={t("settings.about.plus.title")}
									description={<p>{t("settings.about.plus.description")}</p>}
									{...ids("about-plus")}
								>
									<Link
										className="setting-link plus-shiny"
										to="/settings/plus"
										aria-describedby={`${id}-about-plus-text`}
									>
										<Sparkles aria-hidden="true" size={16} />
										{t("settings.about.plus.action")}
									</Link>
								</Setting>
							)}

							<Setting
								title={t("settings.about.contact.title")}
								description={<p>{t("settings.about.contact.description")}</p>}
								info={<RichText markdown={t("settings.about.contact.info")} />}
								{...ids("about-contact")}
							>
								<Button
									type="button"
									variant="outline"
									aria-describedby={`${id}-about-contact-text`}
									onClick={() => setContact("question")}
								>
									<Mail aria-hidden="true" size={16} />
									{t("settings.about.contact.action")}
								</Button>
							</Setting>

							{aboutLinks
								.filter(({ name }) => name !== "support" || caps.donations)
								.map(({ name, url }) => {
									const key = `settings.about.${name}` as const;
									return (
										<Setting
											key={name}
											title={t(`${key}.title`)}
											description={<p>{t(`${key}.description`)}</p>}
											{...ids(`about-${name}`)}
										>
											<LinkButton
												url={url}
												label={t(`${key}.action`)}
												describedBy={`${id}-about-${name}-text`}
											/>
										</Setting>
									);
								})}
						</Group>
					</div>
				</div>
			</PageMain>
			{contact && <ContactDialog initialTopic={contact} onClose={() => setContact(null)} />}
			<Toast toast={toast} />
			<ScrollToTop />
		</div>
	);
}
