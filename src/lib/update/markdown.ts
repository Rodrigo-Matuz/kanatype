/**
 * A deliberately small Markdown subset for release notes: `#`/`##`/`###` headings, `-`/`*`
 * lists, paragraphs, **bold**, *italic* and `code`. Links keep only their text and HTML stays
 * literal text: the notes are not signed, so nothing in them may become markup or a link.
 */

export type Inline = { kind: "text" | "bold" | "italic" | "code"; text: string };
export type Block =
	| { kind: "heading"; level: 1 | 2 | 3; content: Inline[] }
	| { kind: "list"; items: Inline[][] }
	| { kind: "paragraph"; content: Inline[] };

const MAX_LENGTH = 20_000;
const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_/g;

export function parseInline(source: string): Inline[] {
	const text = source.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1");
	const result: Inline[] = [];
	let last = 0;
	for (const match of text.matchAll(INLINE)) {
		const index = match.index ?? 0;
		if (index > last) result.push({ kind: "text", text: text.slice(last, index) });
		if (match[1] !== undefined) result.push({ kind: "code", text: match[1] });
		else if (match[2] !== undefined || match[3] !== undefined)
			result.push({ kind: "bold", text: match[2] ?? match[3] });
		else result.push({ kind: "italic", text: match[4] ?? match[5] });
		last = index + match[0].length;
	}
	if (last < text.length) result.push({ kind: "text", text: text.slice(last) });
	return result;
}

export function parseNotes(markdown: string): Block[] {
	const blocks: Block[] = [];
	let paragraph: string[] = [];
	let list: Inline[][] | null = null;
	const flush = () => {
		if (paragraph.length) {
			blocks.push({ kind: "paragraph", content: parseInline(paragraph.join(" ")) });
			paragraph = [];
		}
		if (list) {
			blocks.push({ kind: "list", items: list });
			list = null;
		}
	};
	for (const raw of markdown.slice(0, MAX_LENGTH).split(/\r?\n/)) {
		const line = raw.trim();
		const heading = /^(#{1,3})\s+(.*)$/.exec(line);
		const item = /^[-*+]\s+(.*)$/.exec(line);
		if (!line) {
			flush();
		} else if (heading) {
			flush();
			blocks.push({
				kind: "heading",
				level: heading[1].length as 1 | 2 | 3,
				content: parseInline(heading[2]),
			});
		} else if (item) {
			if (paragraph.length) flush();
			list ??= [];
			list.push(parseInline(item[1]));
		} else if (list && /^\s{2,}/.test(raw)) {
			// Continuation of the previous list item.
			list[list.length - 1].push({ kind: "text", text: ` ${line}` });
		} else {
			if (list) flush();
			paragraph.push(line);
		}
	}
	flush();
	return blocks;
}
