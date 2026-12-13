import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";

/** The two READMEs are the same page in two languages: this keeps them from drifting apart. */
const files = { en: "README.md", pt: "README.pt-BR.md" } as const;
const text = (file: string) => readFileSync(file, "utf8").replace(/\r\n/g, "\n");
const en = text(files.en);
const pt = text(files.pt);

/** Everything outside code fences, so `#` comments in code are not taken for headings. */
const prose = (source: string) => source.replace(/```[\s\S]*?```/g, "");
const headings = (source: string) =>
	[...prose(source).matchAll(/^(#{1,6}) (.+)$/gm)].map((m) => ({
		level: m[1].length,
		title: m[2],
	}));
const fences = (source: string) =>
	[...source.matchAll(/```(\w*)\n([\s\S]*?)```/g)].map((m) => ({ lang: m[1], code: m[2] }));
const urls = (source: string) =>
	[
		...new Set(
			[...source.matchAll(/https?:\/\/[^\s)"'<>]+/g)].map((m) => m[0].replace(/[.,]$/, "")),
		),
	]
		.filter((url) => !url.startsWith("https://img.shields.io/"))
		.sort();
const relative = (source: string) =>
	[
		...new Set(
			[...source.matchAll(/\]\(([^)#\s:]+)(?:#[^)]*)?\)|src="([^"]+)"/g)].map(
				(m) => m[1] ?? m[2],
			),
		),
	]
		.filter((target) => target && !target.startsWith("http"))
		.sort();
/** GitHub's heading anchors: lower case, punctuation dropped, spaces to hyphens. */
const slug = (title: string) =>
	title
		.toLowerCase()
		.replace(/[`*]/g, "")
		.replace(/[^\p{L}\p{N}\- _]/gu, "")
		.replace(/ /g, "-");

test("each README links to the other, as the first thing on the page", () => {
	expect(en.indexOf("[Português (Brasil)](README.pt-BR.md)")).toBeGreaterThan(-1);
	expect(pt.indexOf("[English](README.md)")).toBeGreaterThan(-1);
	expect(en.indexOf("README.pt-BR.md")).toBeLessThan(en.indexOf("# KanaType"));
	expect(pt.indexOf("README.md")).toBeLessThan(pt.indexOf("# KanaType"));
});

test("both have the same outline: the same number of headings at every level", () => {
	expect(headings(pt).map((h) => h.level)).toEqual(headings(en).map((h) => h.level));
});

test("both show the same pictures, link to the same files and the same sites", () => {
	const withoutSwitch = (list: string[], other: string) =>
		list.filter((target) => target !== other);
	expect(withoutSwitch(relative(pt), "README.md")).toEqual(
		withoutSwitch(relative(en), "README.pt-BR.md"),
	);
	expect(urls(pt)).toEqual(urls(en));
	const images = (source: string) =>
		[...source.matchAll(/<img src="(assets\/[^"]+)"/g)].map((m) => m[1]);
	expect(images(pt)).toEqual(images(en));
});

test("every code block is there in both, and the commands are identical", () => {
	const a = fences(en);
	const b = fences(pt);
	expect(b.map((f) => f.lang)).toEqual(a.map((f) => f.lang));
	a.forEach((fence, index) => {
		// Commands and configuration must match exactly; only the explanatory comments differ.
		if (["bash", "nix"].includes(fence.lang)) expect(b[index].code).toBe(fence.code);
		if (fence.lang === "sh") {
			const bare = (code: string) => code.replace(/\s+#.*$/gm, "");
			expect(bare(b[index].code)).toBe(bare(fence.code));
		}
	});
});

test("every link inside a page points at a heading that exists in that page", () => {
	for (const source of [en, pt]) {
		const anchors = new Set(headings(source).map((h) => slug(h.title)));
		const wanted = [...source.matchAll(/\]\(#([^)]+)\)/g)].map((m) => decodeURIComponent(m[1]));
		for (const anchor of wanted) expect(anchors.has(anchor), anchor).toBe(true);
	}
});

test("both give the same numbers where the page gives numbers", () => {
	const numbers = (source: string) =>
		[...prose(source).matchAll(/\b\d[\d.,]*\b/g)].map((m) => m[0].replace(/[.,]/g, ""));
	// Counts such as 2,211 / 2.211 differ only in the separator; compare them without it.
	expect(numbers(pt).sort()).toEqual(numbers(en).sort());
});
