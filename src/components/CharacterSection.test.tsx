import { expect, test } from "bun:test";
import { renderToStaticMarkup } from "react-dom/server";
import { getDataByTypes } from "@/data";
import { LanguageProvider } from "@/i18n/LanguageProvider";
import { CharacterSection } from "./CharacterSection";

function html(columns: 1 | 2) {
	return renderToStaticMarkup(
		<LanguageProvider initialLanguage="en">
			<CharacterSection
				title="Hiragana"
				items={getDataByTypes(["hiragana"])}
				table="hiragana"
				columns={columns}
			/>
		</LanguageProvider>,
	);
}

const count = (text: string, needle: string) => text.split(needle).length - 1;

test("two columns put two consonant rows on a line, one column keeps one", () => {
	const one = html(1);
	const two = html(2);
	expect(one).toContain('data-columns="1"');
	expect(two).toContain('data-columns="2"');
	// The same rows and characters either way; only the number of lines changes.
	expect(count(one, 'class="kana-row"')).toBe(count(two, 'class="kana-row"'));
	expect(count(one, 'class="kana-line"')).toBeGreaterThan(count(two, 'class="kana-line"'));
	expect(count(one, "<button")).toBe(count(two, "<button"));
});
