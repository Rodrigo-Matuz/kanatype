import en from "../src/i18n/locales/en.json";
import { validateCatalog } from "../src/i18n/translation";
import { GENERATED, writeLocales } from "./locales";

// Register any added or removed language files first.
if (writeLocales()) console.log(`Updated ${GENERATED} with the language files on disk.`);
const { catalogs, languages } = await import("../src/i18n/locales.generated");

for (const language of languages) {
	if (language === "en") continue;
	try {
		validateCatalog(en, catalogs[language]);
	} catch (error) {
		throw new Error(`src/i18n/locales/${language}.json: ${(error as Error).message}`);
	}
}
console.log(
	`Translation keys and placeholders match (${Object.keys(en).length} keys, ${languages.join(", ")}).`,
);
