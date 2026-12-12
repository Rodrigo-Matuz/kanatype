import { isTauri } from "@tauri-apps/api/core";
import { ExternalLink, ShieldCheck } from "lucide-react";
import { useTheme } from "next-themes";
import { useId } from "react";
import { Link } from "react-router-dom";
import Header from "@/components/Header";
import { ScrollToTop } from "@/components/ScrollToTop";
import { Button } from "@/components/ui/button";
import { SegmentedControl } from "@/components/ui/segmented";
import { Toast, useToast } from "@/components/ui/toast";
import UpdateBanner from "@/components/update/UpdateBanner";
import { useUpdate } from "@/components/update/UpdateProvider";
import { useZoomRequest } from "@/hooks/useZoom";
import { useLanguage } from "@/i18n/LanguageProvider";
import { type Language, languageName, languages } from "@/i18n/translation";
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

/** One setting: a title and a short description, with its control beside or below them. */
function Setting({
	title,
	description,
	children,
	titleId,
	descriptionId,
}: {
	title: string;
	description: React.ReactNode;
	children: React.ReactNode;
	titleId: string;
	descriptionId: string;
}) {
	return (
		<section className="setting" aria-labelledby={titleId}>
			<div className="setting-copy">
				<h2 id={titleId}>{title}</h2>
				<div id={descriptionId} className="setting-description">
					{description}
				</div>
			</div>
			<div className="setting-control">{children}</div>
		</section>
	);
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
	const { language, setLanguage, t } = useLanguage();
	const { theme, setTheme } = useTheme();
	const { updater, state } = useUpdate();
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
	const zoom = useZoomRequest(show);
	const [devFactors, setDevFactors] = usePreference(zoomFactorsDev);
	const id = useId();
	const ids = (name: string) => ({
		titleId: `${id}-${name}`,
		descriptionId: `${id}-${name}-text`,
	});

	const updateStatus =
		state.status === "checking"
			? t("settings.version.checking")
			: state.status === "current"
				? t("settings.version.current")
				: null;

	return (
		<div className="app-shell settings-shell">
			<Header mode="settings" />
			<main className="settings-main">
				<div className="settings-intro">
					<p className="eyebrow">{t("settings.eyebrow")}</p>
					<h1>{t("settings.title")}</h1>
					<p>{t("settings.intro")}</p>
				</div>

				<div className="settings-list">
					<Setting
						title={t("settings.language.title")}
						description={<p>{t("settings.language.description")}</p>}
						{...ids("language")}
					>
						<select
							className="setting-select"
							value={language}
							aria-labelledby={`${id}-language`}
							aria-describedby={`${id}-language-text`}
							onChange={(event) => setLanguage(event.target.value as Language)}
						>
							{languages.map((code) => (
								<option key={code} value={code} lang={code}>
									{languageName(code)}
								</option>
							))}
						</select>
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
							onChange={(event) => setStart(parseStartPage(event.target.value))}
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

					{capabilities().zoom && (
						<Setting
							title={t("settings.zoom.title")}
							description={
								<>
									<p>{t("settings.zoom.description")}</p>
									{import.meta.env.DEV && <p>{t("settings.zoom.dev")}</p>}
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
										defaultValue={(devFactors ?? zoom.factors).join(", ")}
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
							description={<p>{t("settings.window.description")}</p>}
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
								<span className="setting-switch-track" aria-hidden="true">
									<span className="setting-switch-thumb" />
								</span>
								<span aria-hidden="true">
									{t(windowButtons ? "settings.on" : "settings.off")}
								</span>
							</button>
						</Setting>
					)}

					{!touchFirst() && (
						<Setting
							title={t("settings.keyboardHints.title")}
							description={<p>{t("settings.keyboardHints.description")}</p>}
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
								<span className="setting-switch-track" aria-hidden="true">
									<span className="setting-switch-thumb" />
								</span>
								<span aria-hidden="true">
									{t(hintsWanted ? "settings.on" : "settings.off")}
								</span>
							</button>
						</Setting>
					)}

					<Setting
						title={t("settings.history.title")}
						description={
							<>
								<p>{t("settings.history.description")}</p>
								{!capabilities().history && <p>{t("settings.history.browser")}</p>}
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

					{capabilities().discord && (
						<Setting
							title={t("settings.discord.title")}
							description={<p>{t("settings.discord.description")}</p>}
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
								<span className="setting-switch-track" aria-hidden="true">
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
								<span className="setting-switch-track" aria-hidden="true">
									<span className="setting-switch-thumb" />
								</span>
								<span aria-hidden="true">
									{t(discordShowMode ? "settings.on" : "settings.off")}
								</span>
							</button>
						</Setting>
					)}

					{capabilities().discord && discord && (
						<Setting
							title={t("settings.discordStreak.title")}
							description={<p>{t("settings.discordStreak.description")}</p>}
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
								<span className="setting-switch-track" aria-hidden="true">
									<span className="setting-switch-thumb" />
								</span>
								<span aria-hidden="true">
									{t(discordShowStreak ? "settings.on" : "settings.off")}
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

					{updater && (
						<Setting
							title={t("settings.updates.title")}
							description={<p>{t("settings.updates.description")}</p>}
							{...ids("updates")}
						>
							<div className="setting-actions">
								<button
									type="button"
									role="switch"
									className="setting-switch"
									aria-checked={autoCheck}
									aria-labelledby={`${id}-updates`}
									aria-describedby={`${id}-updates-text`}
									onClick={() => setAutoCheck(!autoCheck)}
								>
									<span className="setting-switch-track" aria-hidden="true">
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
									onClick={() => void updater.check()}
								>
									{t("settings.updates.check")}
								</Button>
							</div>
						</Setting>
					)}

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
							</>
						}
						{...ids("version")}
					>
						<UpdateBanner notify={show} />
					</Setting>
				</div>
				<h2 className="settings-group">{t("settings.about.title")}</h2>
				<div className="settings-list">
					{aboutLinks.map(({ name, url }) => {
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
				</div>
			</main>
			<Toast toast={toast} />
			<ScrollToTop />
		</div>
	);
}
