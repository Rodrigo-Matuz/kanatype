import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { CharacterCard } from "@/components/practice/CharacterCard";
import { curriculumKanji } from "@/data/practice-pool";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import type { JapaneseItem } from "@/types";
import TablePage, { filterReferenceItems } from "./Table";

const person: JapaneseItem = {
	type: "kanji",
	question: "meaning",
	kanji: "人",
	jlptLevel: 5,
	meanings: ["person", "human"],
	onReadings: ["ジン"],
	kunReadings: ["ひと"],
};

function renderReference(language: "en" | "pt-BR") {
	const html = renderToStaticMarkup(
		<MemoryRouter>
			<LanguageProvider initialLanguage={language}>
				<TablePage />
			</LanguageProvider>
		</MemoryRouter>,
	);
	return html.slice(html.indexOf('<main class="reference-main">'));
}

function renderCard(item: JapaneseItem, language: "en" | "pt-BR") {
	return renderToStaticMarkup(
		<LanguageProvider initialLanguage={language}>
			<CharacterCard item={item} />
		</LanguageProvider>,
	);
}

test("Portuguese reference localizes visible copy, search accessibility, and preserves all source licenses and links", () => {
	const html = renderReference("pt-BR");
	expect(html).toContain("A BIBLIOTECA / 02 · TODOS OS NÍVEIS");
	expect(html).toContain("Referência de caracteres.");
	expect(html).toContain("independentemente dos filtros de prática");
	expect(html).toMatch(/\d+ caracteres/);
	expect(html).toContain(
		"Buscar kana ou kanji, leituras japonesas de dicionário (não romaji de kanji)",
	);
	expect(html).toContain('placeholder="Kanji, leituras, significados…"');
	expect(html).toContain("Mostrar mais");
	expect(html).toContain("Sobre estes conjuntos de estudo e fontes dos dados");
	expect(html).toContain("2.211 kanji");
	expect(html).toContain("James William Breen, EDRDG e seus colaboradores");
	expect(html).toContain("CC BY-SA 4.0");
	expect(html).toContain("Tanos compartilha suas listas sob CC BY (versão não especificada)");
	expect(html).toContain("KanjiAPI compilou a correspondência de níveis");
	for (const url of [
		"https://www.edrdg.org/wiki/KANJIDIC_Project.html",
		"https://creativecommons.org/licenses/by-sa/4.0/",
		"https://www.edrdg.org/edrdg/licence.html",
		"https://www.tanos.co.uk/jlpt/",
		"https://github.com/onlyskin/kanjiapi.dev",
		"https://github.com/Rodrigo-Matuz/kanatype/blob/main/docs/DATA_SOURCES.md",
	])
		expect(html).toContain(`href="${url}"`);
	expect(html).not.toContain("THE LIBRARY / 02");
});

test("Portuguese reference cards show translated glosses and no English fallback", () => {
	const html = renderCard(person, "pt-BR");
	expect(html).toContain("N5 · pessoa");
	expect(html).toContain("ジン\u00a0· ひと");
	expect(html).toContain('<span class="character-card-level" aria-hidden="true">N5</span>');
	expect(html).toContain('<span class="character-card-meaning" aria-hidden="true">pessoa</span>');
	expect(html).not.toContain("person");
	expect(html).not.toContain("human");
});

test("English reference card retains dictionary senses", () => {
	const html = renderCard(person, "en");
	expect(html).toContain("N5 · person, human");
});

test("Portuguese search indexes translated meanings, Japanese readings, glyphs and JLPT levels but not English glosses", () => {
	const day = curriculumKanji.find((item) => item.kanji === "日");
	if (!day) throw new Error("Missing 日 fixture");
	for (const query of ["pessoa", "ジン", "ひと", "人", "n5"]) {
		expect(filterReferenceItems([person], query, "pt-BR")).toEqual([person]);
	}
	expect(filterReferenceItems([day], "dia", "pt-BR")).toEqual([day]);
	expect(filterReferenceItems([day], "day", "pt-BR")).toEqual([]);
	expect(filterReferenceItems([day], "person", "pt-BR")).toEqual([]);
	expect(filterReferenceItems([day], "day", "en")).toEqual([day]);
	const idea = curriculumKanji.find((item) => item.kanji === "見");
	if (!idea) throw new Error("Missing 見 fixture");
	expect(filterReferenceItems([idea], "ideia", "pt-BR")).toEqual([idea]);
	expect(filterReferenceItems([idea], "see", "pt-BR")).toEqual([]);
	const untranslated = curriculumKanji.find((item) => item.kanji === "藤");
	if (!untranslated) throw new Error("Missing untranslated 藤 fixture");
	expect(filterReferenceItems([untranslated], "wisteria", "pt-BR")).toEqual([]);
	expect(filterReferenceItems([untranslated], "wisteria", "en")).toEqual([untranslated]);
	expect(
		filterReferenceItems([{ type: "hiragana", kana: "あ", romaji: "a" }], "あ", "pt-BR"),
	).toHaveLength(1);
});

test("the intro and the copy option are one short line each, with the rest behind an (i)", () => {
	const html = renderReference("en");
	// The short lines are on show.
	expect(html).toContain("Every character, whatever you practise. Search below.");
	expect(html).toContain("Copy the level, readings and meanings, not just the character.");
	// Each (i) is named for what it explains, starts closed, and controls a hidden panel.
	const buttons = [...html.matchAll(/<button[^>]*class="info-button"[^>]*>/g)].map((m) => m[0]);
	expect(buttons).toHaveLength(2);
	expect(buttons[0]).toContain('aria-label="More about Character reference."');
	expect(buttons[1]).toContain('aria-label="More about Copy the whole card"');
	for (const button of buttons) expect(button).toContain('aria-expanded="false"');
	const panels = [...html.matchAll(/<div[^>]*class="info-panel"[^>]*>.*?<\/div>/g)].map(
		(m) => m[0],
	);
	expect(panels).toHaveLength(2);
	for (const panel of panels) expect(panel).toContain("hidden");
	// The long text, with the JLPT disclaimer, is still on the page, in the panels.
	expect(panels[0]).toContain("regardless of practice filters");
	expect(panels[0]).toContain("not official exam requirements");
	expect(panels[1]).toContain("N5 万 まん, マン, ten thousand");
	// The switch is described by the short line, not by the panel.
	expect(html).toContain('id="copy-all-text"');
	expect(html).not.toMatch(/id="copy-all-text"[^>]*>[^<]*ten thousand/);
});
