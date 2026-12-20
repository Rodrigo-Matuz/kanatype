import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { buildRegistry, GENERATED, isLocaleSource, renderLocales } from "./locales";

test("the committed language registry matches the files on disk", () => {
	const committed = readFileSync(GENERATED, "utf8").replace(/\r\n/g, "\n");
	// If this fails after adding a language: run `bun run check:translations` (or `bun run dev`).
	expect(committed).toBe(renderLocales());
});

test("languages come from catalog files, English first, meanings by code or base language", () => {
	expect(
		buildRegistry(
			["pt-BR.json", "en.json", "es.json", "fr.json"],
			["pt-meanings.json", "es-meanings.json", "curriculum.json", "similar.json"],
		),
	).toEqual({
		languages: ["en", "es", "fr", "pt-BR"],
		meanings: { es: "es-meanings.json", "pt-BR": "pt-meanings.json" },
	});
	expect(
		buildRegistry(["en.json", "pt-BR.json"], ["pt-meanings.json", "pt-BR-meanings.json"])
			.meanings,
	).toEqual({ "pt-BR": "pt-BR-meanings.json" });
	expect(() => buildRegistry(["en.json", "spanish.json"], [])).toThrow("language codes");
	expect(() => buildRegistry(["es.json"], [])).toThrow("en.json is required");
});

test("only catalog and meanings files trigger a refresh", () => {
	expect(isLocaleSource("F:\\Repos\\kanatype\\src\\i18n\\locales\\es.json")).toBe(true);
	expect(isLocaleSource("/repo/src/data/jlpt/es-meanings.json")).toBe(true);
	expect(isLocaleSource("/repo/src/data/jlpt/similar.json")).toBe(false);
	expect(isLocaleSource("/repo/src/i18n/translation.ts")).toBe(false);
	expect(isLocaleSource("/repo/src/i18n/locales/README.md")).toBe(false);
});
