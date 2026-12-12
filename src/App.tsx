import McpBridge from "@/components/mcp/McpBridge";
import { capabilities } from "@/lib/platform";
import "@/App.css";

import { useEffect, useMemo } from "react";
import { Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { useCloseFlush } from "@/hooks/useCloseFlush";
import { useDiscordPresence } from "@/hooks/useDiscordPresence";
import { useLearningRecorder } from "@/hooks/useLearningRecorder";
import { usePracticeSession } from "@/hooks/usePracticeSession";
import { useProgress } from "@/hooks/useProgress";
import { useLanguage } from "@/i18n/LanguageProvider";
import type { PresenceActivity } from "@/lib/discord/payload";
import { readPreference, startPage } from "@/lib/preferences";
import { startRedirect } from "@/lib/startPage";
import CardsPage from "@/pages/Cards";
import NotFoundPage from "@/pages/NotFound";
import PlusPage from "@/pages/Plus";
import PracticePage from "@/pages/Practice";
import PrivacyDataPage from "@/pages/PrivacyData";
import ResultsPage from "@/pages/Results";
import SettingsPage from "@/pages/Settings";
import TablePage from "@/pages/Table";
import TextPage from "@/pages/Text";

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

	useEffect(() => {
		document.title = t("app.title");
		const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
		if (description) description.content = t("practice.intro");
	}, [t]);

	return (
		<>
			{capabilities().mcp && <McpBridge />}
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
		</>
	);
}
