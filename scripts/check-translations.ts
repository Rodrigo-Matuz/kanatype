import { readFileSync } from "node:fs";
import en from "../src/i18n/locales/en.json";
import { validateCatalog } from "../src/i18n/translation";
import { markupShape } from "../src/lib/update/markdown";
import { GENERATED, writeLocales } from "./locales";
import { catalogFiles, firstOutOfOrder } from "./sort-locales";

// Register any added or removed language files first.
if (writeLocales()) console.log(`Updated ${GENERATED} with the language files on disk.`);
for (const file of catalogFiles()) {
	const outOfOrder = firstOutOfOrder(readFileSync(file, "utf8"));
	if (outOfOrder) {
		throw new Error(
			`${file}: keys are not sorted (first: "${outOfOrder}"). Run \`bun run locales:sort\`.`,
		);
	}
}
const { catalogs, languages } = await import("../src/i18n/locales.generated");

for (const language of languages) {
	if (language === "en") continue;
	try {
		validateCatalog(en, catalogs[language]);
		const other: Record<string, string> = catalogs[language];
		for (const [key, text] of Object.entries(en)) {
			if (markupShape(text) !== markupShape(other[key] ?? "")) {
				throw new Error(`"${key}" is not marked up like the English text`);
			}
		}
	} catch (error) {
		throw new Error(`src/i18n/locales/${language}.json: ${(error as Error).message}`);
	}
}
console.log(
	`Translation keys and placeholders match (${Object.keys(en).length} keys, ${languages.join(", ")}).`,
);
