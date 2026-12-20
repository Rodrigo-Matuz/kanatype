import { contentKey, deckKey } from "@/lib/cards/library";
import type { AttemptRecord, LearningExport } from "./learningStore";
import { migrations } from "./schema";
import type { SqlTransaction, SqlValue } from "./sql";

/**
 * Restoring a backup: the file is an export (`Settings > Privacy and your data > Save a copy`), so
 * every export ever made can be restored. Reading is pure: `parseBackup` checks the text and counts
 * what is in it, and only then can `restoreRows` replace the data, in one transaction, so a file
 * that fails halfway leaves everything as it was.
 */

/** The newest schema this app knows; a file made by a newer app is refused. */
export const LATEST_SCHEMA = migrations[migrations.length - 1]?.version ?? 0;

/** The schema version that first had each section. An older file has no later sections. */
const SECTION_SINCE = {
	meta: 1,
	sessions: 1,
	attempts: 1,
	dailyTotals: 1,
	baselines: 1,
	texts: 2,
	textChallenges: 2,
	cards: 3,
	cardReviews: 4,
} as const;
type Section = keyof typeof SECTION_SINCE;

/** An export whose sections that its version did not have yet are missing. */
export type BackupData = Pick<LearningExport, "app" | "kind" | "schemaVersion" | "exportedAt"> &
	Partial<Omit<LearningExport, "app" | "kind" | "schemaVersion" | "exportedAt">>;

/**
 * What `parseBackup` counts in a backup file, for the restore dialog to show: the number of rows of
 * each section, `schemaVersion`, and `exportedAt` in epoch ms. `days` counts the daily totals rows.
 */
export type BackupSummary = {
	exportedAt: number;
	schemaVersion: number;
	sessions: number;
	attempts: number;
	days: number;
	typingRuns: number;
	cardReviews: number;
	texts: number;
	cards: number;
	/** Parts of a damaged database that the export could not read; they restore as empty. */
	unreadable: string[];
};

/** Why `parseBackup` refused a file. */
export type BackupProblem =
	/** Not JSON at all. */
	| "not-json"
	/** JSON, but not a KanaType export. */
	| "not-kanatype"
	/** Made by a newer KanaType than this one. */
	| "newer"
	/** A KanaType export with a missing or malformed part. */
	| "damaged";

/**
 * The result of `parseBackup`: the checked data with its summary, or the problem. For a damaged
 * file `detail` names the part that is wrong.
 */
export type ParsedBackup =
	| { ok: true; data: BackupData; summary: BackupSummary }
	| { ok: false; problem: BackupProblem; detail?: string };

type Check = (value: unknown) => boolean;
/** Check for a string. */
const text = (v: unknown): v is string => typeof v === "string";
/** Check for a finite number (not NaN or infinite). */
const num = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
/** Check for a boolean. */
const flag = (v: unknown): v is boolean => typeof v === "boolean";
/** A check that also accepts null. */
const orNull =
	(check: Check): Check =>
	(v) =>
		v === null || check(v);
/** A check for an array whose every item passes `check`. */
const list =
	(check: Check): Check =>
	(v) =>
		Array.isArray(v) && v.every(check);
/** Whether `v` is an object that is not null and not an array. */
const isObject = (v: unknown): v is Record<string, unknown> =>
	typeof v === "object" && v !== null && !Array.isArray(v);
/**
 * A check for an object whose listed fields each pass their check; other fields are not looked
 * at.
 */
const shape =
	(fields: Record<string, Check>): Check =>
	(v) =>
		isObject(v) && Object.entries(fields).every(([key, check]) => check(v[key]));

const RECORD_SHAPES: Record<Exclude<Section, "meta">, Check> = {
	sessions: shape({
		id: text,
		kind: text,
		startedAt: num,
		endedAt: orNull(num),
		activeMs: num,
		scripts: text,
		kanaMode: text,
		format: text,
		jlptLevel: num,
		jlptScope: text,
		language: text,
		platform: text,
		answered: num,
		firstTryCorrect: num,
		bestStreak: num,
	}),
	attempts: shape({
		id: text,
		sessionId: text,
		at: num,
		promptKey: text,
		shownAs: text,
		format: text,
		outcome: text,
		firstTry: orNull(flag),
		wrongCount: num,
		wrongLabels: list(text),
		hinted: flag,
		responseMs: orNull(num),
		activeMs: num,
	}),
	dailyTotals: shape({
		day: text,
		shown_as: text,
		format: text,
		answered: num,
		first_try_correct: num,
		skipped: num,
		hinted: num,
		active_ms: num,
		response_ms_sum: num,
		response_count: num,
	}),
	baselines: shape({
		promptKey: text,
		seen: num,
		lapses: num,
		confusions: (v) => isObject(v) && Object.values(v).every(num),
	}),
	texts: shape({
		id: text,
		title: text,
		source: text,
		content: text,
		bytes: num,
		graphemes: num,
		createdAt: num,
		lastPracticedAt: orNull(num),
	}),
	textChallenges: shape({
		id: text,
		textId: orNull(text),
		at: num,
		characters: num,
		typed: num,
		correct: num,
		incorrect: num,
		corrected: num,
		deleted: num,
		activeMs: num,
		idleMs: num,
		cpm: orNull(num),
		wpm5: orNull(num),
		accuracy: orNull(num),
		completed: flag,
		errorGraphemes: list(shape({ grapheme: text, count: num })),
	}),
	cards: shape({
		id: text,
		deck: list(text),
		front: text,
		answers: list(text),
		tags: list(text),
		createdAt: num,
		memory: shape({ strength: num, seen: num, times: list(num) }),
	}),
	cardReviews: shape({
		id: text,
		cardId: orNull(text),
		at: num,
		mode: text,
		result: num,
		firstTry: flag,
		hinted: flag,
		timeMs: orNull(num),
	}),
};

/** Reads a backup file's text. Nothing is written. */
export function parseBackup(raw: string): ParsedBackup {
	let value: unknown;
	try {
		value = JSON.parse(raw);
	} catch {
		return { ok: false, problem: "not-json" };
	}
	if (!isObject(value) || value.app !== "KanaType" || value.kind !== "learning-data") {
		return { ok: false, problem: "not-kanatype" };
	}
	const version = value.schemaVersion;
	if (!num(version) || !Number.isInteger(version) || version < 1) {
		return { ok: false, problem: "damaged", detail: "schemaVersion" };
	}
	if (version > LATEST_SCHEMA) return { ok: false, problem: "newer" };
	if (!num(value.exportedAt)) return { ok: false, problem: "damaged", detail: "exportedAt" };

	const unreadable = Array.isArray(value.unreadable) ? value.unreadable.map(String) : [];
	const data: Record<string, unknown> = {
		app: "KanaType",
		kind: "learning-data",
		schemaVersion: version,
		exportedAt: value.exportedAt,
	};
	for (const [section, since] of Object.entries(SECTION_SINCE) as [Section, number][]) {
		if (since > version) continue;
		const part = value[section];
		if (section === "meta") {
			if (!isObject(part) || !Object.values(part).every(text)) {
				return { ok: false, problem: "damaged", detail: section };
			}
		} else if (!list(RECORD_SHAPES[section])(part)) {
			return { ok: false, problem: "damaged", detail: section };
		}
		data[section] = part;
	}
	// Ids are what rows are told apart by, so a repeated one means the file was edited or broken.
	for (const section of [
		"sessions",
		"attempts",
		"texts",
		"textChallenges",
		"cards",
		"cardReviews",
	]) {
		const rows = (data[section] ?? []) as { id: string }[];
		if (new Set(rows.map((row) => row.id)).size !== rows.length) {
			return { ok: false, problem: "damaged", detail: `${section}: repeated id` };
		}
	}
	const cardRows = (data.cards ?? []) as { deck: string[]; front: string; answers: string[] }[];
	const keys = new Set(cardRows.map((c) => contentKey(c.deck, c.front, c.answers)));
	if (keys.size !== cardRows.length) {
		return { ok: false, problem: "damaged", detail: "cards: the same card twice" };
	}
	const count = (section: Section) => (data[section] as unknown[] | undefined)?.length ?? 0;
	return {
		ok: true,
		data: data as BackupData,
		summary: {
			exportedAt: value.exportedAt,
			schemaVersion: version,
			sessions: count("sessions"),
			attempts: count("attempts"),
			days: count("dailyTotals"),
			typingRuns: count("textChallenges"),
			cardReviews: count("cardReviews"),
			texts: count("texts"),
			cards: count("cards"),
			unreadable,
		},
	};
}

/** What `LearningStore.restoreAll` reports after a restore. */
export type RestoreResult = {
	/** Answers whose practice session is not in the file, so they were left out. */
	skippedAttempts: number;
};

/** Deleted in this order so a foreign key never blocks it (children first). */
const WIPE: [Section, string[]][] = [
	["cardReviews", ["card_reviews"]],
	["textChallenges", ["text_challenges"]],
	["attempts", ["attempts"]],
	["sessions", ["sessions"]],
	["dailyTotals", ["rollups_daily"]],
	["baselines", ["baselines"]],
	["meta", ["meta"]],
	// Reviews name their card, so they go with the cards even if the (older) file has none.
	["cards", ["card_reviews", "card_memory", "cards"]],
	["texts", ["texts"]],
];

/**
 * Replaces, inside the transaction `tx`, every part of the database that the file has. Parts the
 * file's version did not have yet are left as they are. `insertAttempts` is the store's own batched
 * insert, so a restore and a recording write answers the same way.
 */
export async function restoreRows(
	tx: SqlTransaction,
	data: BackupData,
	stamp: number,
	insertAttempts: (
		tx: SqlTransaction,
		attempts: readonly AttemptRecord[],
		now: number,
	) => Promise<void>,
): Promise<RestoreResult> {
	for (const [section, tables] of WIPE) {
		if (data[section] === undefined) continue;
		for (const table of tables) await tx.execute(`DELETE FROM ${table}`);
	}

	for (const [key, value] of Object.entries(data.meta ?? {})) {
		await tx.execute("INSERT INTO meta (key, value) VALUES (?,?)", [key, value]);
	}
	const sessionIds = new Set<string>();
	for (const s of data.sessions ?? []) {
		sessionIds.add(s.id);
		await tx.execute(
			`INSERT INTO sessions (id, kind, started_at, ended_at, active_ms, scripts, kana_mode, format, jlpt_level, jlpt_scope, language, platform, answered, first_try_correct, best_streak, updated_at)
			VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
			[
				s.id,
				s.kind,
				s.startedAt,
				s.endedAt,
				Math.round(s.activeMs),
				s.scripts,
				s.kanaMode,
				s.format,
				s.jlptLevel,
				s.jlptScope,
				s.language,
				s.platform,
				s.answered,
				s.firstTryCorrect,
				s.bestStreak,
				stamp,
			],
		);
	}
	const attempts = (data.attempts ?? []).filter((a) => sessionIds.has(a.sessionId));
	await insertAttempts(tx, attempts, stamp);
	for (const d of data.dailyTotals ?? []) {
		await tx.execute(
			`INSERT INTO rollups_daily (day, shown_as, format, answered, first_try_correct, skipped, hinted, active_ms, response_ms_sum, response_count, updated_at)
			VALUES (?,?,?,?,?,?,?,?,?,?,?)`,
			[
				String(d.day),
				String(d.shown_as),
				String(d.format),
				Number(d.answered),
				Number(d.first_try_correct),
				Number(d.skipped),
				Number(d.hinted),
				Number(d.active_ms),
				Number(d.response_ms_sum),
				Number(d.response_count),
				stamp,
			],
		);
	}
	for (const b of data.baselines ?? []) {
		await tx.execute(
			"INSERT INTO baselines (prompt_key, seen, lapses, confusions, seeded_at) VALUES (?,?,?,?,?)",
			[b.promptKey, b.seen, b.lapses, JSON.stringify(b.confusions), stamp],
		);
	}

	for (const t of data.texts ?? []) {
		await tx.execute(
			"INSERT INTO texts (id, title, source, content, bytes, graphemes, created_at, last_practiced_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)",
			[
				t.id,
				t.title,
				t.source,
				t.content,
				t.bytes,
				t.graphemes,
				t.createdAt,
				t.lastPracticedAt,
				stamp,
			],
		);
	}
	for (const c of data.textChallenges ?? []) {
		// A run of a text that is not in the file becomes an unnamed run, as when a text is deleted.
		await tx.execute(
			`INSERT INTO text_challenges (id, text_id, at, characters, typed, correct, incorrect, corrected, deleted, active_ms, idle_ms, cpm, wpm5, accuracy, completed, error_graphemes, updated_at)
			SELECT ?, (SELECT id FROM texts WHERE id = ?), ?,?,?,?,?,?,?,?,?,?,?,?,?,?,?`,
			[
				c.id,
				c.textId,
				c.at,
				c.characters,
				c.typed,
				c.correct,
				c.incorrect,
				c.corrected,
				c.deleted,
				c.activeMs,
				c.idleMs,
				c.cpm,
				c.wpm5,
				c.accuracy,
				c.completed ? 1 : 0,
				JSON.stringify(c.errorGraphemes),
				stamp,
			],
		);
	}

	for (const card of data.cards ?? []) {
		await tx.execute(
			"INSERT INTO cards (id, deck, front, answers, tags, content_key, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?)",
			[
				card.id,
				deckKey(card.deck),
				card.front,
				JSON.stringify(card.answers),
				JSON.stringify(card.tags),
				contentKey(card.deck, card.front, card.answers),
				card.createdAt,
				stamp,
			],
		);
		const { strength, seen, times } = card.memory;
		// Like the app, a card nobody has answered has no memory row.
		if (seen > 0 || strength > 0 || times.length > 0) {
			await tx.execute(
				"INSERT INTO card_memory (card_id, strength, seen, times, updated_at) VALUES (?,?,?,?,?)",
				[card.id, strength, seen, JSON.stringify(times), stamp],
			);
		}
	}
	for (const r of data.cardReviews ?? []) {
		await tx.execute(
			`INSERT INTO card_reviews (id, card_id, at, mode, result, first_try, hinted, time_ms, updated_at)
			SELECT ?, (SELECT id FROM cards WHERE id = ?), ?,?,?,?,?,?,?`,
			[
				r.id,
				r.cardId,
				r.at,
				r.mode,
				r.result,
				r.firstTry ? 1 : 0,
				r.hinted ? 1 : 0,
				r.timeMs,
				stamp,
			] satisfies SqlValue[],
		);
	}
	return { skippedAttempts: (data.attempts?.length ?? 0) - attempts.length };
}
