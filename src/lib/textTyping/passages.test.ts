import { expect, test } from "bun:test";
import { buildPassages, PARAGRAPH_MAX, pickPassage, WHOLE_CAP } from "./passages";
import { segmentFallback } from "./segment";

const SHORT =
	"吾輩は猫である。名前はまだ無い。\n\nどこで生れたかとんと見当がつかぬ。\n\n何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。";

test("paragraph mode gives one passage per paragraph", () => {
	expect(buildPassages(SHORT, { kind: "paragraph" })).toEqual([
		"吾輩は猫である。名前はまだ無い。",
		"どこで生れたかとんと見当がつかぬ。",
		"何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。",
	]);
});

test("empty, blank and whitespace-only texts give no passages", () => {
	for (const text of ["", "   ", "\n\n\n", "\uFEFF"]) {
		for (const kind of [
			{ kind: "paragraph" },
			{ kind: "whole" },
			{ kind: "chars", target: 100 },
		] as const) {
			expect(buildPassages(text, kind)).toEqual([]);
		}
	}
});

test("character mode joins paragraphs until the passage is long enough", () => {
	const passages = buildPassages(SHORT, { kind: "chars", target: 30 });
	expect(passages.length).toBe(2);
	expect(passages[0]).toBe(
		"吾輩は猫である。名前はまだ無い。\n\nどこで生れたかとんと見当がつかぬ。",
	);
	expect(passages.join("\n\n")).toBe(SHORT);
});

test("whole mode keeps a short text as it is and caps a long one at a sentence end", () => {
	expect(buildPassages(SHORT, { kind: "whole" })).toEqual([SHORT]);
	const long = "これは文です。".repeat(2000);
	const [passage] = buildPassages(long, { kind: "whole" });
	const length = [...passage].length;
	expect(length).toBeLessThanOrEqual(WHOLE_CAP);
	expect(length).toBeGreaterThan(WHOLE_CAP * 0.5);
	expect(passage.endsWith("。")).toBe(true);
});

test("a very long paragraph is cut at sentence ends, never in the middle of a character", () => {
	const paragraph = `${"Hello world. ".repeat(400)}👨\u200D👩\u200D👧 end.`;
	const passages = buildPassages(paragraph, { kind: "paragraph" });
	expect(passages.length).toBeGreaterThan(1);
	for (const passage of passages) {
		expect(segmentFallback(passage).length).toBeLessThanOrEqual(PARAGRAPH_MAX * 1.5);
		expect(passage.endsWith(".")).toBe(true);
	}
	expect(passages.join(" ")).toContain("👨\u200D👩\u200D👧 end.");
});

test("a long text with no sentence ends is still cut, by length", () => {
	const text = "あ".repeat(5000);
	const passages = buildPassages(text, { kind: "paragraph" });
	expect(passages.length).toBeGreaterThan(1);
	expect(passages.every((p) => [...p].length <= PARAGRAPH_MAX)).toBe(true);
	expect(passages.join("")).toBe(text);
});

test("line breaks can be turned into spaces", () => {
	expect(
		buildPassages("one\ntwo\nthree", { kind: "paragraph" }, { lineBreaksAsSpaces: true }),
	).toEqual(["one two three"]);
	expect(buildPassages("one\ntwo\nthree", { kind: "paragraph" })).toEqual(["one\ntwo\nthree"]);
});

test("a random pick never repeats the previous one when there is a choice", () => {
	const list = ["a", "b", "c"];
	for (let i = 0; i < 50; i++) {
		expect(pickPassage(list, () => i / 50, 1)).not.toBe(1);
	}
	expect(pickPassage(["only"], () => 0.9, 0)).toBe(0);
	expect(pickPassage([], () => 0.5)).toBe(-1);
});

test("character mode never loses text, whatever the target", () => {
	const text = Array.from({ length: 40 }, (_, i) => `段落${i}。${"文".repeat(i * 7)}`).join(
		"\n\n",
	);
	for (const target of [20, 50, 300, 2000]) {
		const passages = buildPassages(text, { kind: "chars", target });
		expect(passages.join("\n\n").replace(/\s+/g, "")).toBe(text.replace(/\s+/g, ""));
	}
});
