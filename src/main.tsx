import React from "react";
import ReactDOM from "react-dom/client";
import { HashRouter } from "react-router-dom";
import { ThemeProvider } from "@/components/theme-provider";
import { UpdateProvider } from "@/components/update/UpdateProvider";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import App from "./App";

const root = document.getElementById("root");
if (!root) throw new Error("Missing app root element");

ReactDOM.createRoot(root).render(
	<React.StrictMode>
		<LanguageProvider>
			<ThemeProvider>
				<HashRouter>
					<UpdateProvider>
						<App />
					</UpdateProvider>
				</HashRouter>
			</ThemeProvider>
		</LanguageProvider>
	</React.StrictMode>,
);
