import { expect, test } from "bun:test";
import en from "@/i18n/locales/en.json";
import pt from "@/i18n/locales/pt-BR.json";
import { markupShape, parseNotes } from "@/lib/update/markdown";

test("every translation is marked up like the English text", () => {
	const other: Record<string, string> = pt;
	const different = Object.entries(en).filter(
		([key, text]) => markupShape(text) !== markupShape(other[key] ?? ""),
	);
	expect(different.map(([key]) => key)).toEqual([]);
});

test("marked-up texts take no placeholders, so nothing a user typed can become markup", () => {
	const marked = Object.entries(en).filter(([, text]) => markupShape(text) !== "0/0/0/0/0");
	expect(marked.length).toBeGreaterThan(20);
	expect(marked.filter(([, text]) => /\{\w+/.test(text)).map(([key]) => key)).toEqual([]);
});

test("the privacy text reads as headings and a list", () => {
	const blocks = parseNotes(en["data.collected.fields"]).map((block) => block.kind);
	expect(blocks).toEqual(["heading", "list", "heading", "paragraph"]);
	expect(markupShape("### A\n- **b** `c`\n[d](https://e.f)")).toBe("1/1/1/1/1");
});
