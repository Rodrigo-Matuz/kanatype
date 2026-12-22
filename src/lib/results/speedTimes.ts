import type { Progress } from "@/lib/adaptive/model";
import { SPEED_KINDS, type SpeedKind } from "@/lib/adaptive/speed";

/** One character's (or pair's) tracked answer time, all answer formats together. */
export type SpeedRow = { key: string; label: string; avgMs: number; count: number };

/** The katakana spelling of a hiragana string (the two blocks sit 0x60 code points apart). */
const katakanaOf = (text: string) =>
	[...text].map((char) => String.fromCodePoint((char.codePointAt(0) ?? 0) + 0x60)).join("");

/** The glyphs a prompt key names; a pair shows both of its spellings. */
function labelOf(key: string): string {
	const glyphs = key.slice(key.indexOf(":") + 1);
	return key.startsWith("pair:") ? `${glyphs}・${katakanaOf(glyphs)}` : glyphs;
}

/** The tracked times of each kind of question, slowest first. Kinds without one are left out. */
export function speedTimes(progress: Progress): { kind: SpeedKind; rows: SpeedRow[] }[] {
	return SPEED_KINDS.map((kind) => {
		const rows: SpeedRow[] = [];
		for (const [key, stats] of Object.entries(progress.prompts)) {
			const times = Object.values(stats.speed?.[kind] ?? {});
			const count = times.reduce((sum, timed) => sum + timed.count, 0);
			if (count === 0) continue;
			const total = times.reduce((sum, timed) => sum + timed.avgMs * timed.count, 0);
			rows.push({ key, label: labelOf(key), avgMs: total / count, count });
		}
		return { kind, rows: rows.sort((a, b) => b.avgMs - a.avgMs) };
	}).filter((group) => group.rows.length > 0);
}
