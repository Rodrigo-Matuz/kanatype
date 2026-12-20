import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { plainKeys, renderKeys, splitKeys } from "@/components/ui/keys";
import en from "./locales/en.json";
import ptBR from "./locales/pt-BR.json";

const catalogs = { en, "pt-BR": ptBR } as Record<string, Record<string, string>>;

function sources(dir: string, found: string[] = []): string[] {
	for (const name of readdirSync(dir)) {
		const path = join(dir, name);
		if (statSync(path).isDirectory()) sources(path, found);
		else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) found.push(path);
	}
	return found;
}

test("a combination is split into its keys, and a lone plus is the plus key", () => {
	expect(splitKeys("Shift+Enter")).toEqual(["Shift", "Enter"]);
	expect(splitKeys("Ctrl+0")).toEqual(["Ctrl", "0"]);
	expect(splitKeys("+")).toEqual(["+"]);
	expect(splitKeys("Enter")).toEqual(["Enter"]);
});

test("markers become key caps, and text without markers comes back as it was", () => {
	expect(renderKeys("Nothing to press.")).toBe("Nothing to press.");
	const html = renderToStaticMarkup(
		<p>{renderKeys("Hold [[Tab]], or [[Shift+Enter]] to skip.")}</p>,
	);
	expect(html.match(/<kbd data-slot="kbd"/g)).toHaveLength(3);
	expect(html).toContain('data-slot="kbd-group"');
	expect(html).not.toContain("[[");
	expect(html.replace(/<[^>]+>/g, "")).toBe("Hold Tab, or Shift+Enter to skip.");
	expect(plainKeys("Press [[Enter]] now")).toBe("Press Enter now");
});

test("every sentence that names a key in a catalog is shown through key caps, never as raw text", () => {
	const files = sources("src").map((path) => [path, readFileSync(path, "utf8")] as const);
	for (const [language, catalog] of Object.entries(catalogs)) {
		for (const [key, value] of Object.entries(catalog)) {
			if (!value.includes("[[")) continue;
			// Each marker is closed, so a stray bracket cannot show up in the interface.
			expect((value.match(/\[\[/g) ?? []).length, `${language} ${key}`).toBe(
				(value.match(/\]\]/g) ?? []).length,
			);
			if (key.startsWith("tips.")) continue; // shown by the footer, checked below
			const pattern = new RegExp(`\\b(tr|t)\\(\\s*"${key.replace(/\./g, "\\.")}"`, "g");
			const uses = files.flatMap(([path, text]) =>
				[...text.matchAll(pattern)].map((match) => [path, match[1]]),
			);
			expect(uses.length, `${key} is used somewhere`).toBeGreaterThan(0);
			for (const [path, fn] of uses) expect(fn, `${key} in ${path} must use tr()`).toBe("tr");
		}
	}
	const footer = files.find(([path]) => path.endsWith("FooterTips.tsx"))?.[1] ?? "";
	expect(footer).toContain("tr(tip.key)");
});

test("both languages mark the same sentences as naming keys", () => {
	const marked = (catalog: Record<string, string>) =>
		Object.keys(catalog)
			.filter((key) => catalog[key].includes("[["))
			.sort();
	expect(marked(ptBR as Record<string, string>)).toEqual(marked(en as Record<string, string>));
});
