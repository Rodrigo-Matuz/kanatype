import { expect, test } from "bun:test";
import { DEFAULT_START_PAGE, parseStartPage, START_PAGES, startRedirect } from "./startPage";

test("a stored value counts only if it is one of the pages", () => {
	expect(parseStartPage(null)).toBe(DEFAULT_START_PAGE);
	expect(parseStartPage("/nope")).toBe(DEFAULT_START_PAGE);
	expect(parseStartPage("javascript:alert(1)")).toBe(DEFAULT_START_PAGE);
	for (const page of START_PAGES) expect(parseStartPage(page.path)).toBe(page.path);
});

test("only a plain start moves to the chosen page", () => {
	expect(startRedirect("/", "/table")).toBe("/table");
	expect(startRedirect("/", "/")).toBeNull();
	expect(startRedirect("/settings", "/table")).toBeNull();
	expect(startRedirect("/table", "/text")).toBeNull();
});
