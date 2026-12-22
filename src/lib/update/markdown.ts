/**
 * A deliberately small Markdown subset for release notes: `#`/`##`/`###` headings, `-`/`*`
 * lists, paragraphs, **bold**, *italic*, `code` and links. The notes are not signed, so HTML
 * stays literal text, images keep only their alt text, and only `https:` links become links
 * (opened in the system browser); any other link keeps only its text.
 */

export type Inline =
	| { kind: "text" | "bold" | "italic" | "code"; text: string }
	| { kind: "link"; text: string; href: string };
/**
 * A block of release notes: a heading of level 1 to 3, a list of items, or a paragraph, each
 * holding `Inline` parts.
 */
export type Block =
	| { kind: "heading"; level: 1 | 2 | 3; content: Inline[] }
	| { kind: "list"; items: Inline[][] }
	| { kind: "paragraph"; content: Inline[] };

const MAX_LENGTH = 20_000;
const INLINE = /`([^`]+)`|\*\*([^*]+)\*\*|__([^_]+)__|\*([^*\s][^*]*)\*|_([^_\s][^_]*)_/g;

// The target may hold one level of parentheses (e.g. Wikipedia URLs).
const LINK = /(!?)\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))*)\)/g;

/** A link target the notes may open: an absolute `https:` URL, nothing else. */
export function safeLink(href: string): string | null {
	try {
		const url = new URL(href);
		return url.protocol === "https:" ? url.href : null;
	} catch {
		return null;
	}
}

/**
 * Splits one run of text into inline parts: `https:` links, code, bold, italic and plain text.
 * Images and other links keep only their label.
 */
export function parseInline(source: string): Inline[] {
	// Images and links that may not open keep only their text, so emphasis around them still works.
	const text = source.replace(LINK, (link, image: string, label: string, target: string) =>
		!image && safeLink(target) ? link : label,
	);
	const result: Inline[] = [];
	let last = 0;
	for (const match of text.matchAll(LINK)) {
		const index = match.index ?? 0;
		result.push(...parseEmphasis(text.slice(last, index)));
		result.push({ kind: "link", text: match[2], href: safeLink(match[3]) ?? "" });
		last = index + match[0].length;
	}
	result.push(...parseEmphasis(text.slice(last)));
	return result;
}

/** Splits text that has no links into plain, code, bold and italic parts. */
function parseEmphasis(text: string): Inline[] {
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

/**
 * Turns release notes into blocks. Only the first 20,000 characters are read, and a blank line
 * ends a paragraph or list.
 */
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

/**
 * How a text is marked up, as counts of headings, list items, bold runs, code spans and links. A
 * translation must have the same shape as the English text.
 */
export function markupShape(markdown: string): string {
	const count = (pattern: RegExp) => markdown.match(pattern)?.length ?? 0;
	return [
		count(/^#{1,3} /gm),
		count(/^[-*] /gm),
		count(/\*\*[^*]+\*\*/g),
		count(/`[^`]+`/g),
		count(/\]\(https:/g),
	].join("/");
}
