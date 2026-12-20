/**
 * Copies text to the clipboard in a browser, the Tauri desktop webviews (WebView2, WebKitGTK)
 * and mobile webviews. Uses the async Clipboard API when available and falls back to a hidden
 * textarea + `execCommand("copy")` for older webviews. Must run inside a user gesture.
 */
export async function copyText(text: string): Promise<boolean> {
	try {
		if (globalThis.navigator?.clipboard?.writeText) {
			await globalThis.navigator.clipboard.writeText(text);
			return true;
		}
	} catch {
		/* Permission denied or insecure context: try the legacy path. */
	}
	try {
		const doc = globalThis.document;
		if (!doc?.body || typeof doc.execCommand !== "function") return false;
		const area = doc.createElement("textarea");
		area.value = text;
		area.setAttribute("readonly", "");
		area.style.position = "fixed";
		area.style.opacity = "0";
		doc.body.append(area);
		area.select();
		const copied = doc.execCommand("copy");
		area.remove();
		return copied;
	} catch {
		return false;
	}
}
