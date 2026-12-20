import { expect, test } from "bun:test";
import en from "./locales/en.json";
import ptBR from "./locales/pt-BR.json";
import {
	formatMessage,
	placeholderNames,
	resolveLanguage,
	translate,
	validateCatalog,
} from "./translation";

test("Portuguese and English catalogs have the same translation keys", () => {
	expect(Object.keys(ptBR).sort()).toEqual(Object.keys(en).sort());
});

test("Portuguese interface strings and interpolated values come from the JSON catalog", () => {
	expect(translate("pt-BR", "practice.title")).toBe("Aprenda um caractere de cada vez.");
	expect(translate("pt-BR", "practice.coverage.exact", { level: 3 })).toBe("Somente N3");
	expect(translate("en", "practice.coverage.exact", { level: 3 })).toBe("N3 only");
});

test("invalid saved languages fall back to English", () => {
	expect(resolveLanguage("pt-BR")).toBe("pt-BR");
	expect(resolveLanguage("pt-PT")).toBe("en");
	expect(resolveLanguage(null)).toBe("en");
});

test("translation validation rejects missing keys and mismatched placeholders", () => {
	expect(() => validateCatalog({ "practice.count": "{count} items" }, {})).toThrow(
		"Missing translation keys",
	);
	expect(() =>
		validateCatalog(
			{ "practice.count": "{count} items" },
			{ "practice.count": "{total} itens" },
		),
	).toThrow("Placeholder mismatch");
	expect(() => validateCatalog({ PracticeCount: "items" }, { PracticeCount: "itens" })).toThrow(
		"dot-separated",
	);
});

const CARDS = "{count, plural, one {# card} other {# cards}}";

test("a plural picks its branch by the language's rules, and # is the number", () => {
	expect(formatMessage("en", CARDS, { count: 1 })).toBe("1 card");
	expect(formatMessage("en", CARDS, { count: 2 })).toBe("2 cards");
	expect(formatMessage("en", CARDS, { count: 0 })).toBe("0 cards");
	expect(formatMessage("en", CARDS, { count: 1234 })).toBe("1,234 cards");
	const pt = "{count, plural, one {# cartão} other {# cartões}}";
	expect(formatMessage("pt-BR", pt, { count: 1 })).toBe("1 cartão");
	expect(formatMessage("pt-BR", pt, { count: 3 })).toBe("3 cartões");
	// Portuguese treats 0 like 1 in CLDR; the app says "0 cartões".
	expect(formatMessage("pt-BR", pt, { count: 0 })).toBe("0 cartões");
	expect(formatMessage("pt-BR", pt, { count: 1234 })).toBe("1.234 cartões");
});

test("a count already formatted as text still picks the right branch and is shown as given", () => {
	expect(formatMessage("en", CARDS, { count: "1" })).toBe("1 card");
	expect(formatMessage("en", CARDS, { count: "1,234" })).toBe("1,234 cards");
	expect(
		formatMessage("pt-BR", "{count, plural, one {# dia} other {# dias}}", { count: "1.234" }),
	).toBe("1.234 dias");
});

test("exact matches, other placeholders, and text around a plural all work together", () => {
	const message =
		"{who} has {n, plural, =0 {no cards} =1 {one card ({n} in all)} other {# cards}} today.";
	expect(formatMessage("en", message, { who: "Ana", n: 0 })).toBe("Ana has no cards today.");
	expect(formatMessage("en", message, { who: "Ana", n: 1 })).toBe(
		"Ana has one card (1 in all) today.",
	);
	expect(formatMessage("en", message, { who: "Ana", n: 7 })).toBe("Ana has 7 cards today.");
	// A missing value is left visible instead of hiding the problem.
	expect(formatMessage("en", "Hello {name}", {})).toBe("Hello {name}");
	// Messages without any plural are unchanged, even with a # or odd braces.
	expect(formatMessage("en", "Press # then {Enter", {})).toBe("Press # then {Enter");
});

test("the placeholders of a message include its counts and what is inside the branches", () => {
	expect([...placeholderNames("{a} and {n, plural, one {# x {b}} other {# y}}")].sort()).toEqual([
		"a",
		"b",
		"n",
	]);
});

test("a catalog is checked for plurals: the same names in every language, and an other branch", () => {
	expect(() =>
		validateCatalog(
			{ "a.b": CARDS },
			{ "a.b": "{count, plural, one {# cartão} other {# cartões}}" },
		),
	).not.toThrow();
	expect(() => validateCatalog({ "a.b": CARDS }, { "a.b": "{total} cartões" })).toThrow(
		"Placeholder mismatch",
	);
	expect(() =>
		validateCatalog({ "a.b": CARDS }, { "a.b": "{count, plural, one {# cartão}}" }),
	).toThrow("other");
});

test("the plural messages in the catalogs read correctly for one and for many, in both languages", () => {
	expect(translate("en", "cards.decks.deleteAsk", { count: 1 })).toBe("Delete 1 card?");
	expect(translate("en", "cards.decks.deleteAsk", { count: 5 })).toBe("Delete 5 cards?");
	expect(translate("pt-BR", "cards.decks.deleteAsk", { count: 1 })).toBe("Excluir 1 cartão?");
	expect(translate("pt-BR", "cards.decks.deleteAsk", { count: 5 })).toBe("Excluir 5 cartões?");
	expect(translate("pt-BR", "cards.all.ask", { count: 1 })).toBe("Excluir o único cartão?");
	expect(translate("pt-BR", "cards.all.ask", { count: 4 })).toBe("Excluir todos os 4 cartões?");
	expect(translate("en", "cards.all.ask", { count: 4 })).toBe("Delete all 4 cards?");
	expect(translate("en", "results.typing.sub", { n: "1" })).toBe("Average of 1 run");
	expect(translate("en", "results.typing.sub", { n: "12" })).toBe("Average of 12 runs");
	expect(translate("pt-BR", "results.typing.sub", { n: "1" })).toBe("Média de 1 tentativa");
	expect(translate("en", "results.chars.baselines", { n: 1 })).toContain(
		"1 character from your practice. It has no date",
	);
	expect(translate("pt-BR", "results.chars.baselines", { n: 2 })).toContain(
		"2 caracteres da sua prática. Eles não têm datas",
	);
});
