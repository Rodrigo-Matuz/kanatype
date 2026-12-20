import en from "./locales/en.json";
import { catalogs, type Language, languages } from "./locales.generated";

// Languages are discovered from the src/i18n/locales/<code>.json files (see scripts/locales.ts).
export { type Language, languages };
/**
 * A key of the English catalog (`en.json`), so a misspelled key fails to compile. Every other
 * language has the same keys (see `validateCatalog`).
 */
export type TranslationKey = keyof typeof en;

/**
 * Throws if `target` does not match `source`: keys that are not dot-separated and starting with a
 * lower-case letter, missing or extra keys, a plural without an `other` branch, or different
 * placeholders for the same key.
 */
export function validateCatalog(source: Record<string, string>, target: Record<string, string>) {
	const sourceKeys = Object.keys(source);
	if (sourceKeys.some((key) => !/^[a-z][\w-]*(?:\.[a-z][\w-]*)+$/.test(key))) {
		throw new Error("Translation keys must be dot-separated and begin with a letter");
	}
	const missing = sourceKeys.filter((key) => !(key in target));
	const extra = Object.keys(target).filter((key) => !(key in source));
	if (missing.length || extra.length) {
		throw new Error(
			`Missing translation keys: ${missing.join(", ")}; extra keys: ${extra.join(", ")}`,
		);
	}
	const placeholders = (value: string) => [...placeholderNames(value)].sort().join(",");
	for (const key of sourceKeys) {
		const bad = badPlural(source[key]) ?? badPlural(target[key]);
		if (bad) throw new Error(`Plural without an "other" branch in ${key}`);
	}
	for (const key of sourceKeys) {
		if (placeholders(source[key]) !== placeholders(target[key])) {
			throw new Error(`Placeholder mismatch in ${key}`);
		}
	}
}

/**
 * The language for a stored or untrusted value; anything that is not a known language gives
 * English.
 */
export function resolveLanguage(value: unknown): Language {
	return languages.find((code) => code === value) ?? "en";
}

/**
 * The message for `key` in `language` with `values` filled in; falls back to the English text when
 * that language has no entry.
 */
export function translate(
	language: Language,
	key: TranslationKey,
	values: Record<string, string | number> = {},
): string {
	return formatMessage(language, catalogs[language][key] ?? en[key], values);
}

// --- Messages with a count -----------------------------------------------------------------------
//
// A message may hold `{count, plural, one {# card} other {# cards}}`: the branch is picked by the
// language's own plural rules, `#` is the number, and `=0 {...}` matches exactly. Every plural
// needs an `other` branch. Plain `{name}` placeholders work as before. The number may be given as
// a number or as text already formatted for the language ("1,234").

type Part =
	| { kind: "text"; text: string }
	| { kind: "name"; name: string }
	| { kind: "plural"; name: string; branches: Map<string, Part[]> };

/** The index just after the `}` that closes the `{` at `start`, or -1. */
function closing(text: string, start: number): number {
	let depth = 0;
	for (let i = start; i < text.length; i++) {
		if (text[i] === "{") depth += 1;
		else if (text[i] === "}" && --depth === 0) return i + 1;
	}
	return -1;
}

/**
 * Splits a message into text, `{name}` placeholders and `{name, plural, …}` blocks with their
 * branches. An unclosed or unrecognised brace stays as plain text.
 */
function parseMessage(text: string): Part[] {
	const parts: Part[] = [];
	let literal = "";
	const flush = () => {
		if (literal) parts.push({ kind: "text", text: literal });
		literal = "";
	};
	for (let i = 0; i < text.length; ) {
		if (text[i] !== "{") {
			literal += text[i++];
			continue;
		}
		const end = closing(text, i);
		if (end < 0) {
			literal += text.slice(i);
			break;
		}
		const inner = text.slice(i + 1, end - 1);
		const plural = /^(\w+),\s*plural,\s*/.exec(inner);
		if (plural) {
			flush();
			const branches = new Map<string, Part[]>();
			let rest = inner.slice(plural[0].length);
			for (;;) {
				const head = /^\s*(=\d+|\w+)\s*\{/.exec(rest);
				if (!head) break;
				const open = head[0].length - 1;
				const close = closing(rest, open);
				if (close < 0) break;
				branches.set(head[1], parseMessage(rest.slice(open + 1, close - 1)));
				rest = rest.slice(close);
			}
			parts.push({ kind: "plural", name: plural[1], branches });
		} else if (/^\w+$/.test(inner)) {
			flush();
			parts.push({ kind: "name", name: inner });
		} else {
			literal += text.slice(i, end);
		}
		i = end;
	}
	flush();
	return parts;
}

/**
 * Adds every placeholder in `parts` to `into`, including the counts of plurals and the
 * placeholders inside their branches.
 */
function namesIn(parts: readonly Part[], into: Set<string>) {
	for (const part of parts) {
		if (part.kind === "name") into.add(part.name);
		else if (part.kind === "plural") {
			into.add(part.name);
			for (const branch of part.branches.values()) namesIn(branch, into);
		}
	}
}

/** Every placeholder a message uses, including the counts of its plurals. */
export function placeholderNames(message: string): Set<string> {
	const names = new Set<string>();
	namesIn(parseMessage(message), names);
	return names;
}

/**
 * The message itself when any of its plurals, at any depth, has no `other` branch; null when all
 * are fine.
 */
function badPlural(message: string): string | null {
	const check = (parts: readonly Part[]): boolean =>
		parts.every(
			(part) =>
				part.kind !== "plural" ||
				(part.branches.has("other") && [...part.branches.values()].every(check)),
		);
	return check(parseMessage(message)) ? null : message;
}

/** The count in a number or in text such as "1,234" (digits only; counts are whole numbers). */
function countOf(value: string | number | undefined): number {
	if (typeof value === "number") return value;
	const digits = String(value ?? "").replace(/\D/g, "");
	return digits === "" ? Number.NaN : Number(digits);
}

/**
 * Fills `parts` with `values`. A missing value leaves `{name}` in the text. For a plural the
 * branch is `=N` first, then the language's plural category, then `other`; zero always takes
 * `other`. `#` in text becomes `hash`, the count as shown.
 */
function render(
	language: Language,
	parts: readonly Part[],
	values: Record<string, string | number>,
	hash: string,
): string {
	let out = "";
	for (const part of parts) {
		if (part.kind === "text") out += part.text.replace(/#/g, hash);
		else if (part.kind === "name") {
			out += values[part.name] === undefined ? `{${part.name}}` : String(values[part.name]);
		} else {
			const value = values[part.name];
			const count = countOf(value);
			const shown =
				typeof value === "number"
					? new Intl.NumberFormat(language).format(value)
					: String(value);
			// Zero reads as plural in every language here ("0 cards"), whatever CLDR says for it.
			const category =
				count === 0
					? "other"
					: Number.isFinite(count)
						? new Intl.PluralRules(language).select(count)
						: "other";
			const branch =
				part.branches.get(`=${count}`) ??
				part.branches.get(category) ??
				part.branches.get("other");
			out += branch ? render(language, branch, values, shown) : "";
		}
	}
	return out;
}

/**
 * Fills a message's placeholders and plurals with `values` for `language`; a number is shown in
 * that language's format.
 */
export function formatMessage(
	language: Language,
	message: string,
	values: Record<string, string | number> = {},
): string {
	return render(language, parseMessage(message), values, "#");
}

/** A language's own name ("Español"), from its catalog's `app.language.name`. */
export function languageName(language: Language): string {
	return catalogs[language]["app.language.name"] ?? language;
}
