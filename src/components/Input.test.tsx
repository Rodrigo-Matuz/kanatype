import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { curriculumKanji } from "@/data/practice-pool";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import Display from "./Display";
import Input from "./Input";

const person = curriculumKanji.find((item) => item.kanji === "人");
if (!person) throw new Error("Missing 人 from the test curriculum");

test("Portuguese meaning prompt and answer affordances request a Portuguese gloss", () => {
	const html = renderToStaticMarkup(
		<LanguageProvider initialLanguage="pt-BR">
			<Display item={person} />
			<Input
				questionKey="test"
				currentItem={person}
				onCorrect={() => {}}
				onWrong={() => {}}
				onSkip={() => {}}
			/>
		</LanguageProvider>,
	);
	expect(html).toContain("O que significa este caractere N5?");
	expect(html).toContain("Digite um significado…");
	expect(html).toContain("SIGNIFICADO EM PORTUGUÊS");
	expect(html).toContain("Conferir");
	expect(html).not.toContain("ENGLISH MEANING");
});

test("English prompts remain in English and romaji practice remains phonetic", () => {
	const html = renderToStaticMarkup(
		<LanguageProvider initialLanguage="en">
			<Display item={person} />
			<Input
				questionKey="test"
				currentItem={person}
				onCorrect={() => {}}
				onWrong={() => {}}
				onSkip={() => {}}
			/>
		</LanguageProvider>,
	);
	expect(html).toContain("What does this N5 character mean?");
	expect(html).toContain("ENGLISH MEANING");
});

test("asked for a reading, the prompt, label, placeholder and hint all speak of readings, in that script", () => {
	const html = (kanji: "romaji" | "hiragana" | "katakana") =>
		renderToStaticMarkup(
			<LanguageProvider initialLanguage="pt-BR">
				<Display item={person} kanji={kanji} />
				<Input
					questionKey="test"
					kanji={kanji}
					currentItem={person}
					onCorrect={() => {}}
					onWrong={() => {}}
					onSkip={() => {}}
				/>
			</LanguageProvider>,
		);
	const romaji = html("romaji");
	expect(romaji).toContain("Como se lê este caractere N5?");
	expect(romaji).toContain("LEITURA EM ROMAJI");
	expect(romaji).toContain("Digite a leitura…");
	expect(romaji).not.toContain("SIGNIFICADO EM PORTUGUÊS");
	expect(html("hiragana")).toContain("LEITURA EM HIRAGANA");
	expect(html("katakana")).toContain("LEITURA EM KATAKANA");
});
