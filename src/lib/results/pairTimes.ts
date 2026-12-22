import type { Progress } from "@/lib/adaptive/model";

/** One pair's tracked answer time, all answer formats together. */
export type PairTime = { hiragana: string; katakana: string; avgMs: number; count: number };

/** The katakana spelling of a hiragana string (the two blocks sit 0x60 code points apart). */
const katakanaOf = (text: string) =>
	[...text].map((char) => String.fromCodePoint((char.codePointAt(0) ?? 0) + 0x60)).join("");

/** Every pair with a tracked answer time, slowest first. */
export function pairTimes(progress: Progress): PairTime[] {
	const rows: PairTime[] = [];
	for (const [key, stats] of Object.entries(progress.prompts)) {
		if (!key.startsWith("pair:")) continue;
		const times = Object.values(stats.speed ?? {});
		const count = times.reduce((sum, timed) => sum + timed.count, 0);
		if (count === 0) continue;
		const total = times.reduce((sum, timed) => sum + timed.avgMs * timed.count, 0);
		const hiragana = key.slice("pair:".length);
		rows.push({ hiragana, katakana: katakanaOf(hiragana), avgMs: total / count, count });
	}
	return rows.sort((a, b) => b.avgMs - a.avgMs);
}
