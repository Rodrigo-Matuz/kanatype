/**
 * Keeps the language files in `src/i18n/locales` sorted by key, so a new line has one obvious place
 * and two translators adding keys at once do not collide. `bun run locales:sort` sorts them in
 * place; `bun run check:translations` fails when one is out of order.
 */
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const CATALOGS = "src/i18n/locales";

/**
 * The catalog text with its keys in code-unit order (the same on every machine, unlike a
 * locale-aware sort), formatted the way the files are: tabs, one key per line, a final newline.
 * Throws when the text is not a JSON object of strings.
 */
export function sortCatalog(text: string): string {
	const catalog = JSON.parse(text) as Record<string, unknown>;
	if (catalog === null || typeof catalog !== "object" || Array.isArray(catalog)) {
		throw new Error("A catalog is one JSON object of keys and texts");
	}
	const sorted: Record<string, unknown> = {};
	for (const key of Object.keys(catalog).sort()) sorted[key] = catalog[key];
	return `${JSON.stringify(sorted, null, "\t")}\n`;
}

/** The first key that is not in order, or null when the whole catalog is sorted. */
export function firstOutOfOrder(text: string): string | null {
	const keys = Object.keys(JSON.parse(text) as Record<string, unknown>);
	const sorted = [...keys].sort();
	return keys.find((key, index) => key !== sorted[index]) ?? null;
}

/** The catalog files under `root`, as paths relative to it. */
export function catalogFiles(root = process.cwd()): string[] {
	return readdirSync(join(root, CATALOGS))
		.filter((file) => file.endsWith(".json"))
		.map((file) => join(CATALOGS, file));
}

/** Sorts every catalog file in place and returns the ones that changed. */
export function sortCatalogs(root = process.cwd()): string[] {
	const changed: string[] = [];
	for (const file of catalogFiles(root)) {
		const path = join(root, file);
		const current = readFileSync(path, "utf8");
		const next = sortCatalog(current);
		if (next !== current.replace(/\r\n/g, "\n")) {
			writeFileSync(path, next);
			changed.push(file);
		}
	}
	return changed;
}

if (import.meta.main) {
	const changed = sortCatalogs();
	console.log(
		changed.length ? `Sorted ${changed.join(", ")}` : "Every catalog is already sorted",
	);
}
