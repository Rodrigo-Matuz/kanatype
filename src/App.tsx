import "@/App.css";

import { useEffect } from "react";
import { Route, Routes, useLocation } from "react-router-dom";
import { useCloseFlush } from "@/hooks/useCloseFlush";
import { useLearningRecorder } from "@/hooks/useLearningRecorder";
import { usePracticeSession } from "@/hooks/usePracticeSession";
import { useProgress } from "@/hooks/useProgress";
import { useLanguage } from "@/i18n/LanguageProvider";
import PracticePage from "@/pages/Practice";
import PrivacyDataPage from "@/pages/PrivacyData";
import ResultsPage from "@/pages/Results";
import SettingsPage from "@/pages/Settings";
import TablePage from "@/pages/Table";
import TextPage from "@/pages/Text";

export default function App() {
	const { t } = useLanguage();
	const location = useLocation();
	useCloseFlush();
	const history = useLearningRecorder();
	const tracker = useProgress(undefined, undefined, history.record);
	// Above the routes, so a visit to Settings keeps the session going.
	const session = usePracticeSession(tracker, location.pathname === "/", history);

	useEffect(() => {
		document.title = t("app.title");
		const description = document.querySelector<HTMLMetaElement>('meta[name="description"]');
		if (description) description.content = t("practice.intro");
	}, [t]);

	return (
		<Routes>
			<Route path="/" element={<PracticePage session={session} />} />
			<Route path="/results" element={<ResultsPage />} />
			<Route path="/table" element={<TablePage />} />
			<Route path="/text" element={<TextPage />} />
			<Route path="/settings" element={<SettingsPage />} />
			<Route
				path="/settings/data"
				element={<PrivacyDataPage onResetProgress={() => tracker.reset()} />}
			/>
		</Routes>
	);
}
