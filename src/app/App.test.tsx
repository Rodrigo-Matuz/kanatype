import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { LanguageProvider } from "../i18n/LanguageProvider";
import type { Language } from "../i18n/translation";
import App from "./App";

function render(path: string, language: Language = "en") {
	return renderToStaticMarkup(
		<LanguageProvider initialLanguage={language}>
			<MemoryRouter initialEntries={[path]}>{<App />}</MemoryRouter>
		</LanguageProvider>,
	);
}

test("Portuguese practice renders the translated shell; the header keeps only theme and menu", () => {
	const html = render("/", "pt-BR");
	expect(html).toContain("Aprenda um caractere de cada vez.");
	expect(html).toContain("SEU ESPAÇO PARA PRATICAR JAPONÊS");
	expect(html).toContain("Navegação do aplicativo");
	expect(html).toContain("Configurações");
	expect(html).toContain('class="brand-mark"');
	expect(html).toContain("KanaType");
	// Language, reset and update moved to the settings page.
	expect(html).not.toContain("Português (Brasil)");
	expect(html).not.toContain("Redefinir progresso");
});

test("the practice footer shows a tip instead of the GitHub link", () => {
	const html = render("/");
	expect(html).toContain('class="footer-tip"');
	expect(html).not.toContain("Project on GitHub");
	expect(html).not.toContain("Data sources");
});

test("the practice heading is the eyebrow and the headline, without a sentence under them", () => {
	const html = render("/");
	expect(html).toContain("Learn one character at a time.");
	expect(html).not.toContain("recognize JLPT-aligned kanji meanings");
});

test("English practice remains the default", () => {
	const html = render("/");
	expect(html).toContain("Learn one character at a time.");
	expect(html).toContain("YOUR JAPANESE PRACTICE SPACE");
	expect(html).toContain("JAPANESE TYPING PRACTICE<");
});

test("Portuguese reference header keeps the brand and links to practice and settings", () => {
	const html = render("/table", "pt-BR");
	expect(html).toContain("REFERÊNCIA DE CARACTERES");
	expect(html).toContain("Praticar");
	expect(html).toContain("Configurações");
	// The mobile CSS keeps the brand on the reference page, keyed on this attribute.
	expect(html).toContain('data-mode="table"');
	expect(html).toContain("SEU ESPAÇO PARA PRATICAR JAPONÊS");
});

test("settings page: language dropdown, theme, privacy link and version, each described", () => {
	const html = render("/settings", "pt-BR");
	expect(html).toContain('data-mode="settings"');
	expect(html).toMatch(/<select[^>]*class="setting-select"/);
	expect(html).toContain(
		'<option value="pt-BR" lang="pt-BR" selected="">Português (Brasil)</option>',
	);
	expect(html).toContain("English</option>");
	for (const text of ["Idioma", "Tema", "Privacidade e seus dados", "Versão"]) {
		expect(html).toContain(text);
	}
	// Every setting has a description, tied to its control for screen readers.
	const sections = html.match(/<section class="setting"/g) ?? [];
	const descriptions = html.match(/class="setting-description"/g) ?? [];
	expect(sections.length).toBeGreaterThanOrEqual(4);
	expect(descriptions.length).toBe(sections.length);
	// The GitHub link moved here from the practice footer.
	expect(html).toContain("Projeto no GitHub");
	expect(html).toContain("https://github.com/Rodrigo-Matuz/kanatype/issues");
	// Window buttons are a desktop-app setting only.
	expect(html).not.toContain("Botões da janela");
});

test("privacy and data page renders in Portuguese with the delete action in the browser build", () => {
	const html = render("/settings/data", "pt-BR");
	for (const text of [
		"Seus dados.",
		"O que é registrado",
		"Onde fica guardado",
		"O que sai do seu dispositivo",
		"Apagar todos os dados de aprendizado",
	]) {
		expect(html).toContain(text);
	}
	// The browser build has no history database, so no history actions are offered.
	expect(html).toContain("O histórico está disponível nos aplicativos de computador e Android.");
	expect(html).not.toContain("Exportar dados");
});

test("practice starts with kana reading, without hiding the script selector", () => {
	const html = render("/");
	expect(html).toContain("ROMAJI");
	expect(html).toContain("KanaType");
	expect(html).toContain("Kanji");
});

test("reference includes the entire JLPT-aligned library and in-app attribution", () => {
	const html = render("/table");
	expect(html).toContain("ALL LEVELS");
	expect(html).toContain("Showing 120 of ");
	expect(html).toContain("Japanese dictionary readings (not kanji romaji)");
	expect(html).toContain('placeholder="Kanji, readings, meanings…"');
	expect(html).toContain("EDRDG KANJIDIC2");
	expect(html).toContain("James William Breen");
	expect(html).toContain("EDRDG contributors");
	expect(html).toContain("CC BY-SA 4.0");
	expect(html).toContain("https://github.com/siikamiika/similar-kanji");
	expect(html).toContain("MIT licence");
	expect(html).toContain("extract");
	expect(html).toContain("join");
	expect(html).toContain("filter");
	expect(html).toContain("Tanos JLPT resources");
	expect(html).toContain("CC BY (version unspecified)");
	expect(html).toContain("KanjiAPI");
	expect(html).toContain("JLPT-aligned study sets are not official exam requirements");
});
