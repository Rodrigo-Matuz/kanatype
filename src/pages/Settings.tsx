import { isTauri } from "@tauri-apps/api/core";
import { ExternalLink, Mail, ShieldCheck, Sparkles } from "lucide-react";
import { useTheme } from "next-themes";
import { useId, useState } from "react";
import { Link } from "react-router-dom";
import ContactDialog from "@/components/contact/ContactDialog";
import Header from "@/components/Header";
import McpSettings from "@/components/mcp/McpSettings";
import PlusBanner from "@/components/plus/PlusBanner";
import { ScrollToTop } from "@/components/ScrollToTop";
import { Group, Setting } from "@/components/settings/parts";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { Toast, useToast } from "@/components/ui/toast";
import { useLandOnUpdate } from "@/components/update/landOnUpdate";
import UpdateBanner from "@/components/update/UpdateBanner";
import { useUpdate } from "@/components/update/UpdateProvider";
import { useZoomRequest } from "@/hooks/useZoom";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Language, languageName, languages, type TranslationKey } from "@/i18n/translation";
import type { ContactTopic } from "@/lib/contact/message";
import { openExternal } from "@/lib/openExternal";
import { capabilities, touchFirst } from "@/lib/platform";
import {
	autoUpdateCheck,
	discordMode,
	discordStatus,
	discordStreak,
	keyboardHints,
	recordHistory,
	showStreak,
	startPage,
	usePreference,
	windowButtons as windowButtonsPreference,
	zoomFactorsDev,
} from "@/lib/preferences";
import { parseStartPage, START_PAGES } from "@/lib/startPage";
import { useDatabaseStatus } from "@/lib/storage/database";
import { parseFactors, percentLabel, ZOOM_LEVELS } from "@/lib/zoom";
import packageJson from "../../package.json";

function section(id: string, title: TranslationKey) {
	return { id, title };
}

/** Scrolls to a group. A link with a hash would change the route (the app uses hash routing). */
function jumpTo(id: string) {
	const reduce = globalThis.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
	document
		.getElementById(id)
		?.scrollIntoView?.({ behavior: reduce ? "auto" : "smooth", block: "start" });
}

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

export default function SettingsPage() {
	const { language, setLanguage, t, tr } = useLanguage();
	const { theme, setTheme } = useTheme();
	const { updater, state } = useUpdate();
	useLandOnUpdate("settings-about");
	const [autoCheck, setAutoCheck] = usePreference(autoUpdateCheck);
	const [hintsWanted, setHintsWanted] = usePreference(keyboardHints);
	const [recording, setRecording] = usePreference(recordHistory);
	const [streak, setStreak] = usePreference(showStreak);
	const [start, setStart] = usePreference(startPage);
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
	const showPractice = !touchFirst();
	const showDesktop = caps.zoom || caps.windowControls || caps.discord;
	const sections = [
		section("settings-general", "settings.group.general.title"),
		...(showPractice ? [section("settings-practice", "settings.group.practice.title")] : []),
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
			<main className="settings-main">
				<div className="settings-intro">
					<p className="eyebrow">{t("settings.eyebrow")}</p>
					<h1>{t("settings.title")}</h1>
					<p>{t("settings.intro")}</p>
				</div>

				<div className="settings-layout">
					<nav className="settings-nav" aria-label={t("settings.nav.label")}>
						<ul>
							{sections.map((section) => (
								<li key={section.id}>
									<button type="button" onClick={() => jumpTo(section.id)}>
										{t(section.title)}
									</button>
								</li>
							))}
						</ul>
					</nav>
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
						</Group>

						{showPractice && (
							<Group
								id="settings-practice"
								title={t("settings.group.practice.title")}
								description={t("settings.group.practice.description")}
							>
								{!touchFirst() && (
									<Setting
										title={t("settings.keyboardHints.title")}
										description={
											<p>{tr("settings.keyboardHints.description")}</p>
										}
										info={<p>{tr("settings.keyboardHints.info")}</p>}
										{...ids("hints")}
									>
										<button
											type="button"
											role="switch"
											className="setting-switch"
											aria-checked={hintsWanted}
											aria-labelledby={`${id}-hints`}
											aria-describedby={`${id}-hints-text`}
											onClick={() => setHintsWanted(!hintsWanted)}
										>
											<span
												className="setting-switch-track"
												aria-hidden="true"
											>
												<span className="setting-switch-thumb" />
											</span>
											<span aria-hidden="true">
												{t(hintsWanted ? "settings.on" : "settings.off")}
											</span>
										</button>
									</Setting>
								)}
							</Group>
						)}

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
								info={<p>{t("settings.history.info")}</p>}
								{...ids("history")}
							>
								{capabilities().history && (
									<button
										type="button"
										role="switch"
										className="setting-switch"
										aria-checked={recording}
										aria-labelledby={`${id}-history`}
										aria-describedby={`${id}-history-text`}
										onClick={() => setRecording(!recording)}
									>
										<span className="setting-switch-track" aria-hidden="true">
											<span className="setting-switch-thumb" />
										</span>
										<span aria-hidden="true">
											{t(recording ? "settings.on" : "settings.off")}
										</span>
									</button>
								)}
							</Setting>

							{capabilities().history && (
								<Setting
									title={t("settings.streak.title")}
									description={<p>{t("settings.streak.description")}</p>}
									info={<p>{t("settings.streak.info")}</p>}
									{...ids("streak")}
								>
									<button
										type="button"
										role="switch"
										className="setting-switch"
										aria-checked={streak}
										aria-labelledby={`${id}-streak`}
										aria-describedby={`${id}-streak-text`}
										onClick={() => setStreak(!streak)}
									>
										<span className="setting-switch-track" aria-hidden="true">
											<span className="setting-switch-thumb" />
										</span>
										<span aria-hidden="true">
											{t(streak ? "settings.on" : "settings.off")}
										</span>
									</button>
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
										<button
											type="button"
											role="switch"
											className="setting-switch"
											aria-checked={windowButtons}
											aria-labelledby={`${id}-window`}
											aria-describedby={`${id}-window-text`}
											onClick={() => setWindowButtons(!windowButtons)}
										>
											<span
												className="setting-switch-track"
												aria-hidden="true"
											>
												<span className="setting-switch-thumb" />
											</span>
											<span aria-hidden="true">
												{t(windowButtons ? "settings.on" : "settings.off")}
											</span>
										</button>
									</Setting>
								)}

								{capabilities().discord && (
									<Setting
										title={t("settings.discord.title")}
										description={<p>{t("settings.discord.description")}</p>}
										info={<p>{t("settings.discord.info")}</p>}
										{...ids("discord")}
									>
										<button
											type="button"
											role="switch"
											className="setting-switch"
											aria-checked={discord}
											aria-labelledby={`${id}-discord`}
											aria-describedby={`${id}-discord-text`}
											onClick={() => setDiscord(!discord)}
										>
											<span
												className="setting-switch-track"
												aria-hidden="true"
											>
												<span className="setting-switch-thumb" />
											</span>
											<span aria-hidden="true">
												{t(discord ? "settings.on" : "settings.off")}
											</span>
										</button>
									</Setting>
								)}

								{capabilities().discord && discord && (
									<Setting
										nested
										title={t("settings.discordMode.title")}
										description={<p>{t("settings.discordMode.description")}</p>}
										{...ids("discordmode")}
									>
										<button
											type="button"
											role="switch"
											className="setting-switch"
											aria-checked={discordShowMode}
											aria-labelledby={`${id}-discordmode`}
											aria-describedby={`${id}-discordmode-text`}
											onClick={() => setDiscordShowMode(!discordShowMode)}
										>
											<span
												className="setting-switch-track"
												aria-hidden="true"
											>
												<span className="setting-switch-thumb" />
											</span>
											<span aria-hidden="true">
												{t(
													discordShowMode
														? "settings.on"
														: "settings.off",
												)}
											</span>
										</button>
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
										<button
											type="button"
											role="switch"
											className="setting-switch"
											aria-checked={discordShowStreak}
											aria-labelledby={`${id}-discordstreak`}
											aria-describedby={`${id}-discordstreak-text`}
											onClick={() => setDiscordShowStreak(!discordShowStreak)}
										>
											<span
												className="setting-switch-track"
												aria-hidden="true"
											>
												<span className="setting-switch-thumb" />
											</span>
											<span aria-hidden="true">
												{t(
													discordShowStreak
														? "settings.on"
														: "settings.off",
												)}
											</span>
										</button>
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
										{updater && (
											<>
												<p>{t("settings.updates.description")}</p>
											</>
										)}
									</>
								}
								info={updater ? <p>{t("settings.updates.info")}</p> : undefined}
								{...ids("version")}
							>
								<div className="setting-stack">
									<UpdateBanner notify={show} />
									{updater && (
										<div className="setting-actions">
											<button
												type="button"
												role="switch"
												className="setting-switch"
												aria-checked={autoCheck}
												aria-label={t("settings.updates.title")}
												aria-describedby={`${id}-version-text`}
												onClick={() => setAutoCheck(!autoCheck)}
											>
												<span
													className="setting-switch-track"
													aria-hidden="true"
												>
													<span className="setting-switch-thumb" />
												</span>
												<span aria-hidden="true">
													{t(autoCheck ? "settings.on" : "settings.off")}
												</span>
											</button>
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
								</div>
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
								info={<p>{t("settings.about.contact.info")}</p>}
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
			</main>
			{contact && <ContactDialog initialTopic={contact} onClose={() => setContact(null)} />}
			<Toast toast={toast} />
			<ScrollToTop />
		</div>
	);
}
