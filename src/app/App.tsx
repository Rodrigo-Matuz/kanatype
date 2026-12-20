import McpBridge from "@/components/mcp/McpBridge";
import { ScrollProgress } from "@/components/motion/ScrollProgress";
import { capabilities } from "@/lib/platform/platform";
import "@/app/App.css";

import { Suspense, useEffect, useMemo } from "react";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import BackupPrompt from "@/components/privacy/BackupPrompt";
import { useCloseFlush } from "@/hooks/desktop/useCloseFlush";
import { useDiscordPresence } from "@/hooks/desktop/useDiscordPresence";
import { usePracticeSession } from "@/hooks/practice/usePracticeSession";
import { useProgress } from "@/hooks/practice/useProgress";
import { useAutoBackupSchedule } from "@/hooks/storage/useAutoBackup";
import { useLearningRecorder } from "@/hooks/storage/useLearningRecorder";
import { useLanguage } from "@/i18n/LanguageProvider";
import { readPreference, startPage } from "@/lib/core/preferences";
import { startRedirect } from "@/lib/core/startPage";
import type { PresenceActivity } from "@/lib/discord/payload";
import {
	CardsPage,
	NotFoundPage,
	PlusPage,
	PrivacyDataPage,
	ResultsPage,
	SettingsPage,
	TablePage,
	TextPage,
} from "@/pages/lazyPages";
import PracticePage from "@/pages/Practice/Practice";

/**
 * The app shell: opens the start page chosen in Settings, owns the learning history, progress
 * tracker and practice session above the routes (so they survive a visit to Settings), keeps
 * Discord presence and the page title in step with the current page, and renders the routes. The
 * MCP bridge is mounted only where the build supports it.
 */
export default function App() {
	const { t } = useLanguage();
	const location = useLocation();
	const navigate = useNavigate();
	// Open on the page chosen in Settings, once, when the app starts on its plain address.
	// biome-ignore lint/correctness/useExhaustiveDependencies: only the first location matters
	useEffect(() => {
		const target = startRedirect(location.pathname, readPreference(startPage));
		if (target) navigate(target, { replace: true });
	}, []);
	useCloseFlush();
	const history = useLearningRecorder();
	const tracker = useProgress(undefined, undefined, history.record);
	// Above the routes, so a visit to Settings keeps the session going.
	const session = usePracticeSession(tracker, location.pathname === "/", history);

	const activity = useMemo<PresenceActivity>(
		() =>
			location.pathname === "/"
				? {
						kind: "practice",
						scripts: session.scripts,
						kanaMode: session.kanaMode,
						format: session.format,
						streak: session.streak,
					}
				: location.pathname === "/text"
					? { kind: "text" }
					: location.pathname === "/cards"
						? { kind: "cards" }
						: { kind: "idle" },
		[location.pathname, session.scripts, session.kanaMode, session.format, session.streak],
	);
	useDiscordPresence(activity);
	useAutoBackupSchedule();

	useEffect(() => {
		document.title = t("app.title");
		const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
		if (description) description.content = t("practice.intro");
	}, [t]);

	return (
		<>
			<ScrollProgress />
			{capabilities().mcp && <McpBridge />}
			{capabilities().autoBackup && <BackupPrompt />}
			<Suspense fallback={null}>
				<Routes>
					<Route path="/" element={<PracticePage session={session} />} />
					<Route path="/results" element={<ResultsPage />} />
					<Route path="/table" element={<TablePage />} />
					<Route path="/text" element={<TextPage />} />
					<Route path="/cards" element={<CardsPage />} />
					<Route path="/settings" element={<SettingsPage />} />
					<Route
						path="/settings/data"
						element={<PrivacyDataPage onResetProgress={() => tracker.reset()} />}
					/>
					<Route path="/settings/plus" element={<PlusPage />} />
					<Route path="*" element={<NotFoundPage />} />
				</Routes>
			</Suspense>
		</>
	);
}
