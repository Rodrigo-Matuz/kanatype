import { expect, test } from "bun:test";
import { getPracticePool } from "@/data/practice-pool";
import { promptKey } from "@/lib/adaptive/keys";
import type { JapaneseItem } from "@/types";
import { answerFormats, formatOf } from "./modes";
import {
	activeMs,
	activityOf,
	questionKeyOf,
	reduceSession,
	type SessionDeps,
	type SessionEvent,
	type SessionState,
	startSession,
} from "./session";

/** A draw that walks the pool in order, so every test is reproducible. */
function deps(): SessionDeps & { draws: number } {
	const state = { draws: 0 };
	return Object.assign(state, {
		pool: getPracticePool,
		pick(pool: readonly JapaneseItem[], previous: JapaneseItem | null) {
			const at = previous
				? pool.findIndex((item) => promptKey(item) === promptKey(previous))
				: -1;
			state.draws++;
			return { item: pool[(at + 1) % pool.length], review: state.draws % 2 === 0 };
		},
	});
}

/** The prompt on screen, by value: every pool call builds new item objects. */
const shown = (state: SessionState) => promptKey(state.current);

const selection = { level: 5, scope: "through" } as const;
const begin = (d: SessionDeps, extra: Partial<Parameters<typeof startSession>[0]> = {}) =>
	startSession(
		{ scripts: ["hiragana"], selection, language: "en", format: "type", at: 1000, ...extra },
		d,
	);
const run = (d: SessionDeps, state: SessionState, ...events: SessionEvent[]) =>
	events.reduce((s, e) => reduceSession(s, e, d), state);

test("a session starts on a prompt from the chosen scripts, with nothing counted", () => {
	const d = deps();
	const s = begin(d);
	expect(s.current.type).toBe("hiragana");
	expect([s.completed, s.streak, s.pendingAdvance, s.hinted]).toEqual([0, 0, false, false]);
	expect([s.startedAt, s.shownAt]).toEqual([1000, 1000]);
});

test("a correct answer is credited at once and the prompt waits for the advance", () => {
	const d = deps();
	const first = begin(d);
	const credited = run(d, first, { type: "correct" });
	expect(shown(credited)).toBe(shown(first));
	expect([credited.completed, credited.streak, credited.pendingAdvance]).toEqual([1, 1, true]);
	const next = run(d, credited, { type: "advance", at: 1550 });
	expect(shown(next)).not.toBe(shown(first));
	expect([next.completed, next.streak, next.pendingAdvance, next.shownAt]).toEqual([
		1,
		1,
		false,
		1550,
	]);
});

test("a second correct answer while one waits to advance is not credited twice", () => {
	const d = deps();
	const once = run(d, begin(d), { type: "correct" });
	expect(run(d, once, { type: "correct" })).toBe(once);
});

test("a wrong answer breaks the streak but keeps the prompt", () => {
	const d = deps();
	const s = run(
		d,
		begin(d),
		{ type: "correct" },
		{ type: "advance", at: 2000 },
		{ type: "wrong" },
	);
	expect(s.streak).toBe(0);
	expect(s.completed).toBe(1);
});

test("skip breaks the streak and moves on", () => {
	const d = deps();
	const first = run(d, begin(d), { type: "correct" }, { type: "advance", at: 2000 });
	const skipped = run(d, first, { type: "skip", at: 3000 });
	expect(skipped.streak).toBe(0);
	expect(shown(skipped)).not.toBe(shown(first));
	expect(skipped.shownAt).toBe(3000);
});

test("skipping a credited answer keeps its streak and cancels the pending advance", () => {
	const d = deps();
	const credited = run(d, begin(d), { type: "correct" });
	const skipped = run(d, credited, { type: "skip", at: 2000 });
	expect([skipped.streak, skipped.completed, skipped.pendingAdvance]).toEqual([1, 1, false]);
});

test("a hint is remembered for the prompt and forgotten at the next one", () => {
	const d = deps();
	const hinted = run(d, begin(d), { type: "hint" });
	expect(hinted.hinted).toBe(true);
	expect(run(d, hinted, { type: "hint" })).toBe(hinted);
	expect(run(d, hinted, { type: "advance", at: 2000 }).hinted).toBe(false);
});

test("changing scripts or the JLPT selection cancels a pending advance and draws from the new pool", () => {
	const d = deps();
	const credited = run(d, begin(d), { type: "correct" });
	const katakana = run(d, credited, { type: "scripts", scripts: ["katakana"], at: 2000 });
	expect(katakana.pendingAdvance).toBe(false);
	expect(katakana.current.type).toBe("katakana");
	expect(katakana.completed).toBe(1);

	const kanji = run(d, begin(d, { scripts: ["kanji"] }), {
		type: "selection",
		selection: { level: 4, scope: "exact" },
		at: 2000,
	});
	expect(kanji.selection).toEqual({ level: 4, scope: "exact" });
	expect(kanji.current.type).toBe("kanji");
});

test("changing the answer format during a pending advance moves on rather than re-asking", () => {
	const d = deps();
	const credited = run(d, begin(d), { type: "correct" });
	const changed = run(d, credited, { type: "format", format: "choice-4", at: 2000 });
	expect(changed.format).toBe("choice-4");
	expect(changed.pendingAdvance).toBe(false);
	expect(shown(changed)).not.toBe(shown(credited));
	// The same format again changes nothing.
	expect(run(d, changed, { type: "format", format: "choice-4", at: 3000 })).toBe(changed);
	// Without a pending advance the prompt stays.
	const idle = run(d, begin(d), { type: "format", format: "choice-9", at: 2000 });
	expect(shown(idle)).toBe(shown(begin(d)));
});

test("leaving the page drops a credited answer, and only then", () => {
	const d = deps();
	const idle = begin(d);
	expect(run(d, idle, { type: "leave", at: 2000 })).toBe(idle);
	const credited = run(d, idle, { type: "correct" });
	const left = run(d, credited, { type: "leave", at: 2000 });
	expect(left.pendingAdvance).toBe(false);
	expect(shown(left)).not.toBe(shown(credited));
});

test("a language switch keeps the same question when it exists in the new language", () => {
	const d = deps();
	const s = begin(d);
	const switched = run(d, s, { type: "language", language: "pt-BR", at: 2000 });
	expect(switched.language).toBe("pt-BR");
	expect(shown(switched)).toBe(shown(s));
	expect(switched.shownAt).toBe(s.shownAt);
	expect(run(d, switched, { type: "language", language: "pt-BR", at: 3000 })).toBe(switched);
});

test("a language switch after a credited answer draws a new prompt without crediting again", () => {
	const d = deps();
	const credited = run(d, begin(d), { type: "correct" });
	const switched = run(d, credited, { type: "language", language: "pt-BR", at: 2000 });
	expect(switched.pendingAdvance).toBe(false);
	expect(shown(switched)).not.toBe(shown(credited));
	expect(switched.completed).toBe(1);
});

test("a kanji with no Portuguese meaning is replaced when switching to Portuguese", () => {
	const d = deps();
	const english = getPracticePool(["kanji"], { level: 1, scope: "exact" }, "en");
	const portuguese = getPracticePool(["kanji"], { level: 1, scope: "exact" }, "pt-BR");
	const missing = english.find((item) => !portuguese.includes(item));
	if (!missing) throw new Error("expected an untranslated N1 kanji");
	const start = {
		...begin(d, { scripts: ["kanji"], selection: { level: 1, scope: "exact" } }),
		current: missing,
	};
	const switched = run(d, start, { type: "language", language: "pt-BR", at: 2000 });
	expect(portuguese).toContain(switched.current);
	expect(switched.current).not.toBe(missing);
});

test("hidden time is not counted in how long a prompt has been shown", () => {
	const d = deps();
	let s = begin(d);
	s = run(d, s, { type: "hidden", at: 3000 });
	expect(activeMs(s, 4000)).toBe(2000); // shown 1000 to 3000, then hidden
	s = run(d, s, { type: "hidden", at: 3500 }); // a repeat does not restart the pause
	s = run(d, s, { type: "visible", at: 8000 });
	expect(s.hiddenMs).toBe(5000);
	expect(activeMs(s, 9000)).toBe(9000 - 1000 - 5000);
	expect(run(d, s, { type: "visible", at: 9000 })).toBe(s);
	// A new prompt starts counting from its own start.
	const next = run(d, s, { type: "advance", at: 9000 });
	expect(activeMs(next, 9500)).toBe(500);
});

test("a prompt shown while the page is hidden counts from when it becomes visible", () => {
	const d = deps();
	let s = run(d, begin(d), { type: "hidden", at: 2000 });
	s = run(d, s, { type: "advance", at: 5000 });
	expect(activeMs(s, 5000)).toBe(0);
	s = run(d, s, { type: "visible", at: 7000 });
	expect(activeMs(s, 8000)).toBe(1000); // visible from 7000 only
});

test("the activity snapshot reports what the learner is doing", () => {
	const d = deps();
	const s = run(d, begin(d, { format: "choice-9" }), { type: "correct" });
	expect(activityOf(s)).toEqual({
		scripts: ["hiragana"],
		itemType: "hiragana",
		format: "choice-9",
		answered: 1,
		streak: 1,
		startedAt: 1000,
	});
});

test("the question key follows the prompt, language and JLPT selection", () => {
	const d = deps();
	const s = begin(d);
	const key = questionKeyOf("en", s.current, selection);
	expect(questionKeyOf("en", s.current, selection)).toBe(key);
	expect(questionKeyOf("pt-BR", s.current, selection)).not.toBe(key);
	expect(questionKeyOf("en", s.current, { level: 4, scope: "through" })).not.toBe(key);
	expect(
		questionKeyOf("en", run(d, s, { type: "advance", at: 2000 }).current, selection),
	).not.toBe(key);
});

test("the same events with the same draw give the same session", () => {
	const events: SessionEvent[] = [
		{ type: "correct" },
		{ type: "advance", at: 1600 },
		{ type: "wrong" },
		{ type: "skip", at: 2000 },
		{ type: "scripts", scripts: ["hiragana", "katakana"], at: 3000 },
	];
	const a = events.reduce((s, e) => reduceSession(s, e, deps()), begin(deps()));
	const b = events.reduce((s, e) => reduceSession(s, e, deps()), begin(deps()));
	expect(a).toEqual(b);
});

test("answer formats map to and from the answer-mode setting", () => {
	expect(formatOf({ style: "type", choices: 9 })).toBe("type");
	expect(formatOf({ style: "choice", choices: 4 })).toBe("choice-4");
	expect(formatOf({ style: "choice", choices: 9 })).toBe("choice-9");
	for (const [format, info] of Object.entries(answerFormats)) {
		expect(formatOf(info.settings)).toBe(format as never);
	}
});

test("changing the kana mode draws a prompt from the other pool and cancels a pending advance", () => {
	const d = deps();
	const both = { scripts: ["hiragana", "katakana"] as ("hiragana" | "katakana")[] };
	const mixed = begin(d, both);
	expect(mixed.kanaMode).toBe("mixed");
	expect(mixed.current.type === "hiragana" || mixed.current.type === "katakana").toBe(true);
	const credited = run(d, mixed, { type: "correct" });
	const paired = run(d, credited, { type: "kanaMode", kanaMode: "paired", at: 2000 });
	expect(paired.kanaMode).toBe("paired");
	expect(paired.current.type).toBe("pair");
	expect(paired.pendingAdvance).toBe(false);
	expect(paired.completed).toBe(1);
	expect(run(d, paired, { type: "kanaMode", kanaMode: "paired", at: 3000 })).toBe(paired);
	expect(run(d, paired, { type: "advance", at: 3000 }).current.type).toBe("pair");
});

test("paired mode with one kana script on keeps asking single kana", () => {
	const d = deps();
	const s = run(d, begin(d, { scripts: ["hiragana"] }), {
		type: "kanaMode",
		kanaMode: "paired",
		at: 2000,
	});
	expect(s.current.type).toBe("hiragana");
});

test("a language switch keeps the same pair on screen", () => {
	const d = deps();
	const s = begin(d, { scripts: ["hiragana", "katakana"], kanaMode: "paired" });
	const switched = run(d, s, { type: "language", language: "pt-BR", at: 2000 });
	expect(shown(switched)).toBe(shown(s));
});

test("the same prompt drawn twice in a row is still a new question", () => {
	const again: SessionDeps = {
		pool: getPracticePool,
		pick: (pool) => ({ item: pool[0], review: true }),
	};
	const first = begin(again);
	const answered = run(again, first, { type: "correct" });
	const next = run(again, answered, { type: "advance", at: 1550 });
	expect(shown(next)).toBe(shown(first));
	expect(first.serial).toBe(0);
	expect(next.serial).toBe(1);
	expect(run(again, next, { type: "correct" }, { type: "advance", at: 2000 }).serial).toBe(2);
});
