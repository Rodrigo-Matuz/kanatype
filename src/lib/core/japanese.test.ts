import { expect, test } from "bun:test";
import { japaneseLang } from "./japanese";

test("only text holding Japanese is tagged", () => {
	for (const text of ["こんにちは。", "カタカナ", "日本", "My 旅行 notes"]) {
		expect(japaneseLang(text), text).toBe("ja");
	}
	for (const text of ["", "hello", "Olá, você!", "123"])
		expect(japaneseLang(text)).toBeUndefined();
});
