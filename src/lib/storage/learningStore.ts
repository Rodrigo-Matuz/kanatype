import type { CardLibrary, CardRecord } from "@/lib/cards/library";
import type { TextLibrary, TextRecord } from "@/lib/textTyping/library";
import { createSqlCardLibrary } from "./cardLibrary";
import { type CardReviewLog, type CardReviewResult, createCardReviewLog } from "./cardReviewLog";
import { type ChallengeLog, type ChallengeResult, createChallengeLog } from "./challengeLog";
import { type BackupData, type RestoreResult, restoreRows } from "./restore";
import type { SqlDriver, SqlRow, SqlTransaction, SqlValue } from "./sql";
import { createSqlTextLibrary, listTextRecords } from "./textLibrary";

/** The kind of build a session was recorded on, stored in `sessions.platform`. */
export type Platform = "desktop" | "android" | "web";

/**
 * One practice session in the history (the `sessions` table): a run of answers with no pause longer
 * than `SESSION_GAP_MS`. Times are epoch ms. `scripts`, `kanaMode`, `format`, `jlptLevel`,
 * `jlptScope` and `language` are the practice settings when it started.
 */
export type SessionRecord = {
	id: string;
	kind: "practice";
	startedAt: number;
	endedAt: number | null;
	activeMs: number;
	scripts: string;
	kanaMode: string;
	format: string;
	jlptLevel: number;
	jlptScope: string;
	language: string;
	platform: Platform;
	answered: number;
	firstTryCorrect: number;
	bestStreak: number;
};

/**
 * One answered question in the history (the `attempts` table). `at` is epoch ms, `sessionId` names
 * its `SessionRecord` and `promptKey` is the adaptive model's prompt key. Attempts older than
 * `RAW_RETENTION_MS` are deleted when the database opens.
 */
export type AttemptRecord = {
	id: string;
	sessionId: string;
	at: number;
	promptKey: string;
	/** hiragana, katakana, pair, mixed or kanji. */
	shownAs: string;
	format: string;
	outcome: "correct" | "skipped" | "abandoned";
	firstTry: boolean | null;
	wrongCount: number;
	/** A few of the wrong answers given (at most 3, 32 characters each), for the confusions list. */
	wrongLabels: string[];
	hinted: boolean;
	/** Time from showing the prompt to the first answer, hidden time left out; null if none. */
	responseMs: number | null;
	/** Time the prompt was in front of the learner until it was finished. */
	activeMs: number;
};

/**
 * What the adaptive model already knew about one prompt before history was first switched on: how
 * often it was asked, how often it was failed and which wrong answers came up. `baselinesFrom`
 * makes it from the model's progress.
 */
export type Baseline = {
	promptKey: string;
	seen: number;
	lapses: number;
	confusions: Record<string, number>;
};

/** What a set of answers adds up to: the same sums the day totals keep. */
export type UsageTotals = {
	answered: number;
	firstTryCorrect: number;
	skipped: number;
	hinted: number;
	activeMs: number;
	responseMsSum: number;
	responseCount: number;
};

/** One day's totals for one way a prompt was shown and one answer mode. */
export type DailyTotals = UsageTotals & { day: string; shownAs: string; format: string };

/** Totals for one character (prompt key) over a stretch of time, from the raw attempts. */
export type CharacterTotals = UsageTotals & { promptKey: string };

/**
 * What the insights need beyond `ResultsData`, from `readInsightData`. `previous` holds only
 * `answered` and `firstTryCorrect` per character for the period before the window (the other sums
 * are 0). `mistakes` lists the wrong answers of up to the 5000 newest attempts inside the window
 * that had one.
 */
export type InsightData = {
	previous: CharacterTotals[];
	mistakes: { promptKey: string; labels: string[] }[];
};

/** What the Results page reads: all day totals, plus the per-character totals of a window. */
export type ResultsData = {
	days: DailyTotals[];
	characters: CharacterTotals[];
	/** Practice sessions started inside the window. */
	sessions: number;
	/** Characters the model knew about before history started (no dates, so not in the charts). */
	baselines: number;
	/** What the sessions that started inside the window and had answers add up to. */
	sessionStats: SessionStats;
};

/**
 * Totals over the practice sessions that started inside the Results window and had at least one
 * answer. `longestMs` is the greatest active time of any one session.
 */
export type SessionStats = {
	/** Sessions with at least one answer. */
	count: number;
	activeMs: number;
	longestMs: number;
	answered: number;
	/** The most answers right at the first try in a row, in any one session. */
	bestStreak: number;
};

/**
 * How many rows of each kind the history holds, from `LearningStore.counts`. `days` counts distinct
 * days in the daily totals.
 */
export type LearningCounts = {
	sessions: number;
	attempts: number;
	days: number;
	baselines: number;
	/** Typing runs recorded from the text library. */
	challenges: number;
	/** Answers to cards, recorded from reviews. */
	cardReviews: number;
};

/** Text that should be JSON; a damaged value gives the fallback instead of failing a whole export. */
function parseJson<T>(text: unknown, fallback: T): T {
	try {
		return JSON.parse(String(text)) as T;
	} catch {
		return fallback;
	}
}

/**
 * The content of an export file: the history, texts and cards as `exportAll` and `exportReadable`
 * read them, written by `serializeExport` and read back by `parseBackup`. `exportedAt` is epoch ms
 * and `schemaVersion` is the database version at that time.
 */
export type LearningExport = {
	app: "KanaType";
	kind: "learning-data";
	schemaVersion: number;
	exportedAt: number;
	meta: Record<string, string>;
	sessions: SessionRecord[];
	attempts: AttemptRecord[];
	dailyTotals: SqlRow[];
	baselines: Baseline[];
	/** Typing runs. */
	textChallenges: ChallengeResult[];
	/** Answers to cards in reviews (no card wording). */
	cardReviews: CardReviewResult[];
	/** The learner's own texts, with their content. */
	texts: TextRecord[];
	/** The learner's flashcards, each with how well it is known. */
	cards: CardRecord[];
	/** Only in a recovery export: the parts of a damaged file that could not be read. */
	unreadable?: string[];
};

/** Everything written about practice, behind one interface (SQLite today). */
export interface LearningStore {
	/** The learner's texts: kept whether or not history is recorded. */
	texts: TextLibrary;
	/** The learner's flashcards: kept whether or not history is recorded. */
	cards: CardLibrary;
	/** Typing runs; written only while history is on. */
	challenges: ChallengeLog;
	/** Answers to cards in a review; written only while history is on. */
	cardReviews: CardReviewLog;
	/** Writes sessions (created or updated), attempts and their day totals in one transaction. */
	record(batch: {
		sessions: readonly SessionRecord[];
		attempts: readonly AttemptRecord[];
	}): Promise<void>;
	counts(): Promise<LearningCounts>;
	/**
	 * Everything Results shows. Day totals are kept for ever; per-character totals come from the
	 * raw attempts, which are kept for 12 months, so they cover the window or what is still held.
	 * `sinceAt` is the start of the window in epoch milliseconds, or null for all time.
	 */
	readResults(sinceAt: number | null): Promise<ResultsData>;
	/**
	 * What the insights need beyond `readResults`: the per-character totals of the period before the
	 * window (`previousSinceAt` up to `sinceAt`), and the wrong answers given inside the window.
	 */
	readInsightData(sinceAt: number, previousSinceAt: number | null): Promise<InsightData>;
	/** The size of the database file, in bytes. */
	sizeBytes(): Promise<number>;
	historyStartedAt(): Promise<number | null>;
	/** Raw attempts older than `before` are deleted; sessions and day totals are kept. */
	purgeAttemptsBefore(before: number): Promise<number>;
	/** Card reviews older than `before` are deleted. */
	purgeCardReviewsBefore(before: number): Promise<number>;
	saveBaselines(baselines: readonly Baseline[]): Promise<void>;
	hasSeededBaselines(): Promise<boolean>;
	exportAll(): Promise<LearningExport>;
	/** For a damaged file: whatever can be read, with the unreadable parts listed. Never throws for a section. */
	exportReadable(): Promise<{ data: LearningExport; unreadable: string[] }>;
	/** Deletes sessions, attempts, day totals, baselines, typing runs, card reviews and meta. Not the texts, not settings. */
	deleteAll(): Promise<void>;
	/**
	 * Replaces what is stored with what a backup (an export, read by `parseBackup`) holds: the texts,
	 * the cards with their memory, and the history. All or nothing. Parts that the backup's version
	 * did not have yet are left as they are.
	 */
	restoreAll(data: BackupData): Promise<RestoreResult>;
}

/**
 * Options of `createLearningStore`. `now` returns epoch ms and defaults to the real clock; `dayOf`
 * defaults to the device-local day (`localDay`).
 */
export type StoreOptions = {
	now?: () => number;
	/** The local calendar day of a time, as YYYY-MM-DD. */
	dayOf?: (at: number) => string;
};

/** The calendar day of `at` (epoch ms) in the device's time zone, as YYYY-MM-DD. */
export function localDay(at: number): string {
	const date = new Date(at);
	const pad = (value: number) => String(value).padStart(2, "0");
	return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Usage totals with every count at 0. */
const emptyUsage = (): UsageTotals => ({
	answered: 0,
	firstTryCorrect: 0,
	skipped: 0,
	hinted: 0,
	activeMs: 0,
	responseMsSum: 0,
	responseCount: 0,
});

const CHUNK = 100;
/** A boolean as 1 or 0 for SQL, keeping null as null. */
const flag = (value: boolean | null): number | null => (value === null ? null : value ? 1 : 0);

/**
 * SQL placeholders for a multi-row insert: `rows` groups of `columns` question marks, as
 * `(?,?),(?,?)`.
 */
function placeholders(rows: number, columns: number): string {
	const row = `(${Array.from({ length: columns }, () => "?").join(",")})`;
	return Array.from({ length: rows }, () => row).join(",");
}

/**
 * Inserts attempts through `tx`, 100 rows per statement, with `now` as `updated_at`. Times are
 * rounded to whole milliseconds, and only the first 3 wrong labels are kept, each cut to 32
 * characters. Shared with the restore.
 */
async function insertAttempts(tx: SqlTransaction, attempts: readonly AttemptRecord[], now: number) {
	for (let start = 0; start < attempts.length; start += CHUNK) {
		const chunk = attempts.slice(start, start + CHUNK);
		const values: SqlValue[] = chunk.flatMap((a) => [
			a.id,
			a.sessionId,
			a.at,
			a.promptKey,
			a.shownAs,
			a.format,
			a.outcome,
			flag(a.firstTry),
			a.wrongCount,
			JSON.stringify(a.wrongLabels.slice(0, 3).map((label) => label.slice(0, 32))),
			a.hinted ? 1 : 0,
			a.responseMs === null ? null : Math.round(a.responseMs),
			Math.round(a.activeMs),
			now,
		]);
		await tx.execute(
			`INSERT INTO attempts (id, session_id, at, prompt_key, shown_as, format, outcome, first_try, wrong_count, wrong_labels, hinted, response_ms, active_ms, updated_at) VALUES ${placeholders(chunk.length, 14)}`,
			values,
		);
	}
}

/**
 * Groups attempts into day totals, one per local day (from `dayOf`), script shown and answer
 * format. Response time counts only for attempts that have one.
 */
function rollUp(attempts: readonly AttemptRecord[], dayOf: (at: number) => string) {
	const groups = new Map<
		string,
		{ day: string; shownAs: string; format: string; total: UsageTotals }
	>();
	for (const a of attempts) {
		const day = dayOf(a.at);
		const key = `${day}|${a.shownAs}|${a.format}`;
		let group = groups.get(key);
		if (!group) {
			group = {
				day,
				shownAs: a.shownAs,
				format: a.format,
				total: {
					answered: 0,
					firstTryCorrect: 0,
					skipped: 0,
					hinted: 0,
					activeMs: 0,
					responseMsSum: 0,
					responseCount: 0,
				},
			};
			groups.set(key, group);
		}
		group.total.answered += 1;
		if (a.firstTry === true) group.total.firstTryCorrect += 1;
		if (a.outcome === "skipped") group.total.skipped += 1;
		if (a.hinted) group.total.hinted += 1;
		group.total.activeMs += Math.round(a.activeMs);
		if (a.responseMs !== null) {
			group.total.responseMsSum += Math.round(a.responseMs);
			group.total.responseCount += 1;
		}
	}
	return [...groups.values()];
}

/**
 * The learning history in the local database: sessions, attempts, day totals and baselines,
 * together with the texts, cards, typing runs and card reviews on the same driver. `options.now`
 * (epoch ms) and `options.dayOf` default to the real clock and the device-local day.
 */
export function createLearningStore(driver: SqlDriver, options: StoreOptions = {}): LearningStore {
	const now = options.now ?? Date.now;
	const texts = createSqlTextLibrary(driver, { now });
	const cards = createSqlCardLibrary(driver, { now });
	const challenges = createChallengeLog(driver, { now });
	const cardReviews = createCardReviewLog(driver, { now });
	const dayOf = options.dayOf ?? localDay;
	const count = async (sql: string) => Number((await driver.select(sql))[0]?.n ?? 0);

	/**
	 * Reads every section. When `tolerant`, a section that cannot be read (a damaged file) is left
	 * empty and named in `unreadable`, so a recovery export saves what there is.
	 */
	async function collect(
		tolerant: boolean,
	): Promise<{ data: LearningExport; unreadable: string[] }> {
		const unreadable: string[] = [];
		const read = async <T>(name: string, fallback: T, work: () => Promise<T>): Promise<T> => {
			try {
				return await work();
			} catch (error) {
				if (!tolerant) throw error;
				unreadable.push(name);
				return fallback;
			}
		};
		const meta = await read<Record<string, string>>("meta", {}, async () =>
			Object.fromEntries(
				(await driver.select("SELECT key, value FROM meta")).map((row) => [
					String(row.key),
					String(row.value),
				]),
			),
		);
		const sessions = await read<SessionRecord[]>("sessions", [], async () =>
			(await driver.select("SELECT * FROM sessions ORDER BY started_at")).map(
				(row): SessionRecord => ({
					id: String(row.id),
					kind: "practice",
					startedAt: Number(row.started_at),
					endedAt: row.ended_at === null ? null : Number(row.ended_at),
					activeMs: Number(row.active_ms),
					scripts: String(row.scripts),
					kanaMode: String(row.kana_mode),
					format: String(row.format),
					jlptLevel: Number(row.jlpt_level),
					jlptScope: String(row.jlpt_scope),
					language: String(row.language),
					platform: String(row.platform) as Platform,
					answered: Number(row.answered),
					firstTryCorrect: Number(row.first_try_correct),
					bestStreak: Number(row.best_streak),
				}),
			),
		);
		const attempts = await read<AttemptRecord[]>("attempts", [], async () =>
			(await driver.select("SELECT * FROM attempts ORDER BY at")).map(
				(row): AttemptRecord => ({
					id: String(row.id),
					sessionId: String(row.session_id),
					at: Number(row.at),
					promptKey: String(row.prompt_key),
					shownAs: String(row.shown_as),
					format: String(row.format),
					outcome: String(row.outcome) as AttemptRecord["outcome"],
					firstTry: row.first_try === null ? null : Number(row.first_try) === 1,
					wrongCount: Number(row.wrong_count),
					wrongLabels: parseJson<string[]>(row.wrong_labels, []),
					hinted: Number(row.hinted) === 1,
					responseMs: row.response_ms === null ? null : Number(row.response_ms),
					activeMs: Number(row.active_ms),
				}),
			),
		);
		const dailyTotals = await read<SqlRow[]>("dailyTotals", [], () =>
			driver.select("SELECT * FROM rollups_daily ORDER BY day, shown_as, format"),
		);
		const baselines = await read<Baseline[]>("baselines", [], async () =>
			(await driver.select("SELECT * FROM baselines ORDER BY prompt_key")).map(
				(row): Baseline => ({
					promptKey: String(row.prompt_key),
					seen: Number(row.seen),
					lapses: Number(row.lapses),
					confusions: parseJson<Record<string, number>>(row.confusions, {}),
				}),
			),
		);
		const textChallenges = await read<ChallengeResult[]>("textChallenges", [], () =>
			challenges.list({ limit: 1_000_000 }),
		);
		const cardReviewRows = await read<CardReviewResult[]>("cardReviews", [], () =>
			cardReviews.list({ limit: 1_000_000 }),
		);
		const textRecords = await read<TextRecord[]>("texts", [], () => listTextRecords(driver));
		const cardRecords = await read<CardRecord[]>("cards", [], () => cards.list());
		const schemaVersion = await read("schemaVersion", 0, async () =>
			Number((await driver.select("PRAGMA user_version"))[0]?.user_version ?? 0),
		);
		const data: LearningExport = {
			app: "KanaType",
			kind: "learning-data",
			schemaVersion,
			exportedAt: now(),
			meta,
			sessions,
			attempts,
			dailyTotals,
			baselines,
			textChallenges,
			cardReviews: cardReviewRows,
			texts: textRecords,
			cards: cardRecords,
		};
		if (unreadable.length > 0) data.unreadable = unreadable;
		return { data, unreadable };
	}

	return {
		texts,
		cards,
		challenges,
		cardReviews,
		async record({ sessions, attempts }) {
			if (sessions.length === 0 && attempts.length === 0) return;
			const stamp = now();
			await driver.transaction(async (tx) => {
				for (const s of sessions) {
					await tx.execute(
						`INSERT INTO sessions (id, kind, started_at, ended_at, active_ms, scripts, kana_mode, format, jlpt_level, jlpt_scope, language, platform, answered, first_try_correct, best_streak, updated_at)
						VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)
						ON CONFLICT(id) DO UPDATE SET ended_at = excluded.ended_at, active_ms = excluded.active_ms, answered = excluded.answered, first_try_correct = excluded.first_try_correct, best_streak = excluded.best_streak, updated_at = excluded.updated_at`,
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
				await insertAttempts(tx, attempts, stamp);
				for (const { day, shownAs, format, total } of rollUp(attempts, dayOf)) {
					await tx.execute(
						`INSERT INTO rollups_daily (day, shown_as, format, answered, first_try_correct, skipped, hinted, active_ms, response_ms_sum, response_count, updated_at)
						VALUES (?,?,?,?,?,?,?,?,?,?,?)
						ON CONFLICT(day, shown_as, format) DO UPDATE SET answered = answered + excluded.answered, first_try_correct = first_try_correct + excluded.first_try_correct, skipped = skipped + excluded.skipped, hinted = hinted + excluded.hinted, active_ms = active_ms + excluded.active_ms, response_ms_sum = response_ms_sum + excluded.response_ms_sum, response_count = response_count + excluded.response_count, updated_at = excluded.updated_at`,
						[
							day,
							shownAs,
							format,
							total.answered,
							total.firstTryCorrect,
							total.skipped,
							total.hinted,
							total.activeMs,
							total.responseMsSum,
							total.responseCount,
							stamp,
						],
					);
				}
				if (attempts.length > 0) {
					await tx.execute(
						"INSERT OR IGNORE INTO meta (key, value) VALUES ('history_started_at', ?)",
						[String(Math.min(...attempts.map((a) => a.at)))],
					);
				}
			});
		},

		async counts() {
			return {
				sessions: await count("SELECT COUNT(*) AS n FROM sessions"),
				attempts: await count("SELECT COUNT(*) AS n FROM attempts"),
				days: await count("SELECT COUNT(DISTINCT day) AS n FROM rollups_daily"),
				baselines: await count("SELECT COUNT(*) AS n FROM baselines"),
				challenges: await count("SELECT COUNT(*) AS n FROM text_challenges"),
				cardReviews: await count("SELECT COUNT(*) AS n FROM card_reviews"),
			};
		},

		async readResults(sinceAt) {
			const since = sinceAt ?? 0;
			const totals = (row: SqlRow): UsageTotals => ({
				answered: Number(row.answered ?? 0),
				firstTryCorrect: Number(row.first_try_correct ?? 0),
				skipped: Number(row.skipped ?? 0),
				hinted: Number(row.hinted ?? 0),
				activeMs: Number(row.active_ms ?? 0),
				responseMsSum: Number(row.response_ms_sum ?? 0),
				responseCount: Number(row.response_count ?? 0),
			});
			const days = (
				await driver.select(
					"SELECT day, shown_as, format, answered, first_try_correct, skipped, hinted, active_ms, response_ms_sum, response_count FROM rollups_daily ORDER BY day, shown_as, format",
				)
			).map((row) => ({
				day: String(row.day),
				shownAs: String(row.shown_as),
				format: String(row.format),
				...totals(row),
			}));
			const characters = (
				await driver.select(
					`SELECT prompt_key, COUNT(*) AS answered,
						SUM(CASE WHEN first_try = 1 THEN 1 ELSE 0 END) AS first_try_correct,
						SUM(CASE WHEN outcome = 'skipped' THEN 1 ELSE 0 END) AS skipped,
						SUM(hinted) AS hinted, SUM(active_ms) AS active_ms,
						SUM(response_ms) AS response_ms_sum, COUNT(response_ms) AS response_count
					FROM attempts WHERE at >= ? GROUP BY prompt_key ORDER BY prompt_key`,
					[since],
				)
			).map((row) => ({ promptKey: String(row.prompt_key), ...totals(row) }));
			const sessions = Number(
				(
					await driver.select(
						"SELECT COUNT(*) AS n FROM sessions WHERE started_at >= ?",
						[since],
					)
				)[0]?.n ?? 0,
			);
			const practised = (
				await driver.select(
					`SELECT COUNT(*) AS n, COALESCE(SUM(active_ms), 0) AS active_ms,
						COALESCE(MAX(active_ms), 0) AS longest, COALESCE(SUM(answered), 0) AS answered,
						COALESCE(MAX(best_streak), 0) AS best
					FROM sessions WHERE started_at >= ? AND answered > 0`,
					[since],
				)
			)[0];
			return {
				days,
				characters,
				sessions,
				baselines: await count("SELECT COUNT(*) AS n FROM baselines"),
				sessionStats: {
					count: Number(practised?.n ?? 0),
					activeMs: Number(practised?.active_ms ?? 0),
					longestMs: Number(practised?.longest ?? 0),
					answered: Number(practised?.answered ?? 0),
					bestStreak: Number(practised?.best ?? 0),
				},
			};
		},

		async readInsightData(sinceAt, previousSinceAt) {
			const previous =
				previousSinceAt === null
					? []
					: (
							await driver.select(
								`SELECT prompt_key, COUNT(*) AS answered,
									SUM(CASE WHEN first_try = 1 THEN 1 ELSE 0 END) AS first_try_correct
								FROM attempts WHERE at >= ? AND at < ? GROUP BY prompt_key`,
								[previousSinceAt, sinceAt],
							)
						).map((row) => ({
							...emptyUsage(),
							promptKey: String(row.prompt_key),
							answered: Number(row.answered ?? 0),
							firstTryCorrect: Number(row.first_try_correct ?? 0),
						}));
			const mistakes = (
				await driver.select(
					"SELECT prompt_key, wrong_labels FROM attempts WHERE at >= ? AND wrong_count > 0 ORDER BY at DESC LIMIT 5000",
					[sinceAt],
				)
			).map((row) => ({
				promptKey: String(row.prompt_key),
				labels: parseJson<unknown[]>(row.wrong_labels, []).map(String),
			}));
			return { previous, mistakes };
		},

		async sizeBytes() {
			return count(
				"SELECT page_count * page_size AS n FROM pragma_page_count(), pragma_page_size()",
			);
		},

		async historyStartedAt() {
			const rows = await driver.select(
				"SELECT value FROM meta WHERE key = 'history_started_at'",
			);
			return rows.length ? Number(rows[0].value) : null;
		},

		async purgeAttemptsBefore(before) {
			return (await driver.execute("DELETE FROM attempts WHERE at < ?", [before]))
				.rowsAffected;
		},

		purgeCardReviewsBefore: (before) => cardReviews.purgeBefore(before),

		async saveBaselines(baselines) {
			const stamp = now();
			await driver.transaction(async (tx) => {
				for (const b of baselines) {
					await tx.execute(
						"INSERT INTO baselines (prompt_key, seen, lapses, confusions, seeded_at) VALUES (?,?,?,?,?) ON CONFLICT(prompt_key) DO UPDATE SET seen = excluded.seen, lapses = excluded.lapses, confusions = excluded.confusions",
						[b.promptKey, b.seen, b.lapses, JSON.stringify(b.confusions), stamp],
					);
				}
				await tx.execute(
					"INSERT OR REPLACE INTO meta (key, value) VALUES ('seeded_from_progress', ?)",
					[String(stamp)],
				);
			});
		},

		async hasSeededBaselines() {
			return (
				(
					await driver.select(
						"SELECT 1 AS yes FROM meta WHERE key = 'seeded_from_progress'",
					)
				).length > 0
			);
		},

		exportAll: () => collect(false).then(({ data }) => data),

		exportReadable: () => collect(true),

		async deleteAll() {
			await driver.transaction(async (tx) => {
				for (const table of [
					"card_memory",
					"card_reviews",
					"text_challenges",
					"attempts",
					"sessions",
					"rollups_daily",
					"baselines",
					"meta",
				]) {
					await tx.execute(`DELETE FROM ${table}`);
				}
			});
			// Hand the space back to the file, so the size shown afterwards is true. Best effort.
			await driver.execute("VACUUM").catch(() => undefined);
		},
		async restoreAll(data) {
			const stamp = now();
			const result = await driver.transaction((tx) =>
				restoreRows(tx, data, stamp, insertAttempts),
			);
			await driver.execute("VACUUM").catch(() => undefined);
			return result;
		},
	};
}
