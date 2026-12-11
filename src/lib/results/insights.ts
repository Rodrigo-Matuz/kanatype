import type { CharacterTotals, UsageTotals } from "@/lib/storage/learningStore";
import { accuracyOf, MIN_SAMPLE, sumTotals, wilson } from "./stats";

/**
 * Insights are plain rules over the totals: each one has a minimum sample and says nothing below
 * it. They return data, not text, so the page can translate and format them.
 */
export const MIN_COMPARE = 50;
export const MIN_CONFUSION = 3;
export const MIN_ROW = 30;
/** A change in average recognition time smaller than this share is not reported. */
export const SPEED_CHANGE = 0.2;
export const MAX_PER_KIND = 3;

export type Mistake = { promptKey: string; labels: string[] };

export type Insight =
	| { kind: "confusion"; promptKey: string; answer: string; count: number }
	| { kind: "row"; row: string; rowAccuracy: number; restAccuracy: number }
	| { kind: "improved"; promptKey: string; before: number; after: number }
	| { kind: "accuracy"; direction: "up" | "down"; before: number; after: number }
	| { kind: "speed"; direction: "faster" | "slower"; beforeMs: number; afterMs: number };

const bykey = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** The wrong answer given at least `MIN_CONFUSION` times for the same prompt ("for め you answered nu"). */
export function confusions(
	mistakes: readonly Mistake[],
	characters: readonly CharacterTotals[],
): Insight[] {
	const answered = new Map(characters.map((c) => [c.promptKey, c.answered]));
	const counts = new Map<string, { promptKey: string; answer: string; count: number }>();
	for (const mistake of mistakes) {
		for (const raw of new Set(mistake.labels)) {
			const answer = raw.trim();
			if (!answer) continue;
			const id = `${mistake.promptKey}\u0000${answer.toLowerCase()}`;
			const entry = counts.get(id) ?? { promptKey: mistake.promptKey, answer, count: 0 };
			entry.count += 1;
			counts.set(id, entry);
		}
	}
	return [...counts.values()]
		.filter((e) => e.count >= MIN_CONFUSION && (answered.get(e.promptKey) ?? 0) >= MIN_SAMPLE)
		.sort((a, b) => b.count - a.count || bykey(a.promptKey, b.promptKey))
		.slice(0, MAX_PER_KIND)
		.map((e) => ({ kind: "confusion" as const, ...e }));
}

/** The kana rows, voiced and small kana folded into the row they belong to. */
export const KANA_ROWS = [
	"あいうえお",
	"かきくけこ",
	"さしすせそ",
	"たちつてと",
	"なにぬねの",
	"はひふへほ",
	"まみむめも",
	"やゆよ",
	"らりるれろ",
	"わをん",
] as const;
const SMALL: Record<string, string> = {
	ぁ: "あ",
	ぃ: "い",
	ぅ: "う",
	ぇ: "え",
	ぉ: "お",
	っ: "つ",
	ゃ: "や",
	ゅ: "ゆ",
	ょ: "よ",
	ゎ: "わ",
};

/** The row (its first kana) of a kana prompt key, or null for kanji and anything unknown. */
export function rowOf(promptKey: string): string | null {
	const at = promptKey.indexOf(":");
	const kind = promptKey.slice(0, at);
	if (kind !== "hiragana" && kind !== "katakana" && kind !== "pair") return null;
	const first = [...promptKey.slice(at + 1)][0] ?? "";
	const code = first.codePointAt(0) ?? 0;
	const hira = code >= 0x30a1 && code <= 0x30f6 ? String.fromCodePoint(code - 0x60) : first;
	const base = SMALL[hira] ?? hira.normalize("NFD").charAt(0);
	return KANA_ROWS.find((row) => row.includes(base))?.charAt(0) ?? null;
}

/** A row whose likely accuracy is clearly below the rest of the kana (the ranges do not overlap). */
export function rowPatterns(characters: readonly CharacterTotals[]): Insight[] {
	const rows = new Map<string, CharacterTotals[]>();
	for (const c of characters) {
		const row = rowOf(c.promptKey);
		if (row) rows.set(row, [...(rows.get(row) ?? []), c]);
	}
	const found: (Insight & { kind: "row"; gap: number })[] = [];
	for (const [row, list] of rows) {
		const mine = sumTotals(list);
		const rest = sumTotals([...rows].filter(([r]) => r !== row).flatMap(([, l]) => l));
		if (mine.answered < MIN_ROW || rest.answered < MIN_ROW) continue;
		const a = wilson(mine.firstTryCorrect, mine.answered);
		const b = wilson(rest.firstTryCorrect, rest.answered);
		if (!a || !b || a.high >= b.low) continue;
		found.push({
			kind: "row",
			row,
			rowAccuracy: mine.firstTryCorrect / mine.answered,
			restAccuracy: rest.firstTryCorrect / rest.answered,
			gap: b.low - a.high,
		});
	}
	return found
		.sort((x, y) => y.gap - x.gap || bykey(x.row, y.row))
		.slice(0, MAX_PER_KIND)
		.map(({ gap: _gap, ...insight }) => insight);
}

/** Characters whose range now sits entirely above where it was in the previous period. */
export function improvements(
	current: readonly CharacterTotals[],
	previous: readonly CharacterTotals[],
): Insight[] {
	const before = new Map(previous.map((c) => [c.promptKey, c]));
	const found: { promptKey: string; before: number; after: number; gap: number }[] = [];
	for (const now of current) {
		const was = before.get(now.promptKey);
		if (!was || now.answered < MIN_SAMPLE || was.answered < MIN_SAMPLE) continue;
		const a = wilson(was.firstTryCorrect, was.answered);
		const b = wilson(now.firstTryCorrect, now.answered);
		if (!a || !b || b.low <= a.high) continue;
		found.push({
			promptKey: now.promptKey,
			before: was.firstTryCorrect / was.answered,
			after: now.firstTryCorrect / now.answered,
			gap: b.low - a.high,
		});
	}
	return found
		.sort((x, y) => y.gap - x.gap || bykey(x.promptKey, y.promptKey))
		.slice(0, MAX_PER_KIND)
		.map(({ gap: _gap, ...rest }) => ({ kind: "improved" as const, ...rest }));
}

/** Overall accuracy and recognition time against the previous period of the same length. */
export function comparison(now: UsageTotals, before: UsageTotals): Insight[] {
	const out: Insight[] = [];
	if (now.answered >= MIN_COMPARE && before.answered >= MIN_COMPARE) {
		const a = accuracyOf(before);
		const b = accuracyOf(now);
		if (a.state === "ok" && b.state === "ok") {
			if (b.low > a.high)
				out.push({ kind: "accuracy", direction: "up", before: a.value, after: b.value });
			else if (b.high < a.low)
				out.push({ kind: "accuracy", direction: "down", before: a.value, after: b.value });
		}
	}
	if (now.responseCount >= MIN_COMPARE && before.responseCount >= MIN_COMPARE) {
		const beforeMs = before.responseMsSum / before.responseCount;
		const afterMs = now.responseMsSum / now.responseCount;
		if (beforeMs > 0 && Math.abs(afterMs / beforeMs - 1) >= SPEED_CHANGE)
			out.push({
				kind: "speed",
				direction: afterMs < beforeMs ? "faster" : "slower",
				beforeMs,
				afterMs,
			});
	}
	return out;
}
