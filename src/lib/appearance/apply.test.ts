import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { Window } from "happy-dom";
import { APPEARANCE_CACHE_KEY, APPEARANCE_VARS, applyAppearance } from "./apply";
import { appearanceVars } from "./theme";

const boot = readFileSync(new URL("../../../public/theme-boot.js", import.meta.url), "utf8");

const picks = {
	accent: "#1d4ed8",
	light: { background: "#f4ecd8" },
	dark: { card: "#141826" },
	corners: "round" as const,
};

test("the page gets the mode's variables, the cache for the next start, and loses them again", () => {
	const window = new Window({ url: "http://localhost/" });
	const root = window.document.documentElement as unknown as HTMLElement;
	const storage = window.localStorage as unknown as Storage;
	applyAppearance(root, JSON.stringify(picks), storage);
	expect(root.style.getPropertyValue("--background")).toBe("#f4ecd8");
	expect(root.style.getPropertyValue("--card")).toBe("");
	root.classList.add("dark");
	applyAppearance(root, JSON.stringify(picks), storage);
	expect(root.style.getPropertyValue("--background")).toBe("");
	expect(root.style.getPropertyValue("--card")).toBe("#141826");
	expect(storage.getItem(APPEARANCE_CACHE_KEY)).toContain("--accent-fill");
	applyAppearance(root, null, storage);
	for (const name of APPEARANCE_VARS) expect(root.style.getPropertyValue(name), name).toBe("");
	expect(storage.getItem(APPEARANCE_CACHE_KEY)).toBeNull();
});

test("before the first paint the boot script sets the cached colours, and nothing else", () => {
	const window = new Window({ url: "http://localhost/" });
	window.localStorage.setItem("theme", "dark");
	const cache = appearanceVars(picks);
	cache.dark["--evil"] = "url(http://x)";
	cache.dark.color = "#ffffff";
	window.localStorage.setItem(APPEARANCE_CACHE_KEY, JSON.stringify(cache));
	new Function("localStorage", "document", "window", boot)(
		window.localStorage,
		window.document,
		window,
	);
	const style = window.document.documentElement.style;
	expect(style.getPropertyValue("--card")).toBe("#141826");
	expect(style.getPropertyValue("--corner")).toBe("12px");
	expect(style.getPropertyValue("--evil")).toBe("");
	expect(style.getPropertyValue("color")).toBe("");
});
