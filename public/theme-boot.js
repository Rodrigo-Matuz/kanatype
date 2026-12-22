// Runs before the first paint, so opening in the dark theme shows no light flash. It only repeats
// what next-themes does once the app has loaded: its "theme" key, "system" following the device.
// A file rather than an inline script, so the app's content security policy allows it.
(() => {
	try {
		const stored = localStorage.getItem("theme") || "system";
		const dark =
			stored === "dark" ||
			(stored === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches);
		document.documentElement.classList.add(dark ? "dark" : "light");
		document.documentElement.style.colorScheme = dark ? "dark" : "light";
	} catch {
		// Storage can be unavailable; the app then applies the theme when it loads.
	}
})();
