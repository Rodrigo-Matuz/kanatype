import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { MotionProvider } from "@/components/motion/MotionProvider";
import AppearanceController from "@/components/system/AppearanceController";
import { ThemeProvider } from "@/components/system/ThemeProvider";
import ZoomController from "@/components/system/ZoomController";
import { UpdateProvider } from "@/components/update/UpdateProvider";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { motionLevel, readPreference } from "@/lib/core/preferences";
import { applyMotionLevel } from "@/lib/motion/level";
import { installDesktopGuards } from "@/lib/platform/desktopGuards";
import { capabilities } from "@/lib/platform/platform";
import App from "./app/App";

const root = document.getElementById("root");
if (!root) throw new Error("Missing app root element");

// The desktop app's header is fixed and the page scrolls beneath it (see `--header-h`).
if (capabilities().windowControls) document.documentElement.dataset.windowChrome = "true";

// The motion level is on the page before the first paint, so nothing flashes at the wrong level.
applyMotionLevel(readPreference(motionLevel));

// Development builds keep the menu for Inspect.
if (capabilities().desktopApp && import.meta.env.PROD) installDesktopGuards(document);

ReactDOM.createRoot(root).render(
	<React.StrictMode>
		<LanguageProvider>
			<ThemeProvider>
				<MotionProvider>
					<HashRouter>
						<UpdateProvider>
							<App />
							<ZoomController />
							<AppearanceController />
						</UpdateProvider>
					</HashRouter>
				</MotionProvider>
			</ThemeProvider>
		</LanguageProvider>
	</React.StrictMode>,
);
