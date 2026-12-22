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
		// The learner's own colours and corners, as worked out the last time (see lib/appearance).
		const cached = JSON.parse(localStorage.getItem("kanatype-appearance-vars") || "null");
		const vars = cached?.[dark ? "dark" : "light"] || {};
		for (const [name, value] of Object.entries(vars)) {
			if (/^--[a-z-]+$/.test(name) && /^(#[0-9a-f]{6}|[0-9]{1,2}px)$/.test(value)) {
				document.documentElement.style.setProperty(name, value);
			}
		}
	} catch {
		// Storage can be unavailable; the app then applies the theme when it loads.
	}
})();
