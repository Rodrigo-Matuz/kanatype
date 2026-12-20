import { ThemeProvider as NextThemesProvider } from "next-themes";
import { SystemBars } from "./SystemBars";

/**
 * Light, dark or system theme for the whole app: sets the `class` on `<html>` (what Tailwind's `dark:`
 * needs), follows the OS by default, and keeps the phone's system bars in step (`SystemBars`).
 */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
	return (
		<NextThemesProvider attribute="class" defaultTheme="system" enableSystem>
			<SystemBars />
			{children}
		</NextThemesProvider>
	);
}
