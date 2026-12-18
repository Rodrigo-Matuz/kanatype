import type { Migration } from "./migrations";

/**
 * The learning database, one numbered step per schema change (never edit a shipped step: add the
 * next one). Ids are UUID text and times are UTC epoch milliseconds, with `updated_at` on every
 * row, so a later opt-in backup or sync needs no redesign.
 *
 * Every table and every column has a consumer: Results (practice time, accuracy, hardest and
 * easiest, streaks), the privacy page (counts, size) and export. A new table or column needs an
 * entry in docs/PRIVACY_INVENTORY.md; a test checks that. How to add a step: docs/DATABASE.md.
 */
export const migrations: readonly Migration[] = [
	{
		version: 1,
		statements: [
			// Small key/value facts: when history started, whether the baselines were seeded.
			`CREATE TABLE meta (
				key TEXT PRIMARY KEY NOT NULL,
				value TEXT NOT NULL
			)`,
			// One run of continuous practice: when, for how long, in which mode it started.
			`CREATE TABLE sessions (
				id TEXT PRIMARY KEY NOT NULL,
				kind TEXT NOT NULL,
				started_at INTEGER NOT NULL,
				ended_at INTEGER,
				active_ms INTEGER NOT NULL DEFAULT 0,
				scripts TEXT NOT NULL,
				kana_mode TEXT NOT NULL,
				format TEXT NOT NULL,
				jlpt_level INTEGER NOT NULL,
				jlpt_scope TEXT NOT NULL,
				language TEXT NOT NULL,
				platform TEXT NOT NULL,
				answered INTEGER NOT NULL DEFAULT 0,
				first_try_correct INTEGER NOT NULL DEFAULT 0,
				best_streak INTEGER NOT NULL DEFAULT 0,
				updated_at INTEGER NOT NULL
			)`,
			// One finished question. Raw rows are kept for 12 months; rollups_daily keeps the totals.
			`CREATE TABLE attempts (
				id TEXT PRIMARY KEY NOT NULL,
				session_id TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE,
				at INTEGER NOT NULL,
				prompt_key TEXT NOT NULL,
				shown_as TEXT NOT NULL,
				format TEXT NOT NULL,
				outcome TEXT NOT NULL,
				first_try INTEGER,
				wrong_count INTEGER NOT NULL,
				wrong_labels TEXT NOT NULL,
				hinted INTEGER NOT NULL,
				response_ms INTEGER,
				active_ms INTEGER NOT NULL,
				updated_at INTEGER NOT NULL
			)`,
			"CREATE INDEX attempts_at ON attempts (at)",
			"CREATE INDEX attempts_prompt ON attempts (prompt_key, at)",
			"CREATE INDEX attempts_session ON attempts (session_id)",
			// Day totals, kept for ever: fast charts and the streak calendar.
			`CREATE TABLE rollups_daily (
				day TEXT NOT NULL,
				shown_as TEXT NOT NULL,
				format TEXT NOT NULL,
				answered INTEGER NOT NULL DEFAULT 0,
				first_try_correct INTEGER NOT NULL DEFAULT 0,
				skipped INTEGER NOT NULL DEFAULT 0,
				hinted INTEGER NOT NULL DEFAULT 0,
				active_ms INTEGER NOT NULL DEFAULT 0,
				response_ms_sum INTEGER NOT NULL DEFAULT 0,
				response_count INTEGER NOT NULL DEFAULT 0,
				updated_at INTEGER NOT NULL,
				PRIMARY KEY (day, shown_as, format)
			)`,
			// What the adaptive model already knew before history was recorded: no dates, labelled.
			`CREATE TABLE baselines (
				prompt_key TEXT PRIMARY KEY NOT NULL,
				seen INTEGER NOT NULL,
				lapses INTEGER NOT NULL,
				confusions TEXT NOT NULL,
				seeded_at INTEGER NOT NULL
			)`,
		],
	},
	{
		version: 2,
		statements: [
			// The learner's own texts for typing practice. User content, not analytics: it is kept
			// whether or not practice history is recorded, and only "Delete text library" removes it.
			`CREATE TABLE texts (
				id TEXT PRIMARY KEY NOT NULL,
				title TEXT NOT NULL,
				source TEXT NOT NULL,
				content TEXT NOT NULL,
				bytes INTEGER NOT NULL,
				graphemes INTEGER NOT NULL,
				created_at INTEGER NOT NULL,
				last_practiced_at INTEGER,
				updated_at INTEGER NOT NULL
			)`,
			// One finished (or stopped) run through a passage. Written only while practice history
			// is on. The text is not stored here; deleting a text keeps its results, unnamed.
			`CREATE TABLE text_challenges (
				id TEXT PRIMARY KEY NOT NULL,
				text_id TEXT REFERENCES texts(id) ON DELETE SET NULL,
				at INTEGER NOT NULL,
				characters INTEGER NOT NULL,
				typed INTEGER NOT NULL,
				correct INTEGER NOT NULL,
				incorrect INTEGER NOT NULL,
				corrected INTEGER NOT NULL,
				deleted INTEGER NOT NULL,
				active_ms INTEGER NOT NULL,
				idle_ms INTEGER NOT NULL,
				cpm REAL,
				wpm5 REAL,
				accuracy REAL,
				completed INTEGER NOT NULL,
				error_graphemes TEXT NOT NULL,
				updated_at INTEGER NOT NULL
			)`,
			"CREATE INDEX text_challenges_text ON text_challenges (text_id, at)",
			"CREATE INDEX text_challenges_at ON text_challenges (at)",
		],
	},
	{
		version: 3,
		statements: [
			// The learner's own flashcards. User content, like texts: kept whether or not history is
			// recorded, removed only by deleting cards. `deck` is the path joined with "::" ("" = none),
			// `answers` and `tags` are JSON lists, `content_key` stops the same card being added twice.
			`CREATE TABLE cards (
				id TEXT PRIMARY KEY NOT NULL,
				deck TEXT NOT NULL,
				front TEXT NOT NULL,
				answers TEXT NOT NULL,
				tags TEXT NOT NULL,
				content_key TEXT NOT NULL UNIQUE,
				created_at INTEGER NOT NULL,
				updated_at INTEGER NOT NULL
			)`,
			"CREATE INDEX cards_deck ON cards (deck)",
			// How well a card is known: the result of its last answers, and how long "I remember"
			// took. This is learning data: Delete all learning data clears it and keeps the cards.
			`CREATE TABLE card_memory (
				card_id TEXT PRIMARY KEY NOT NULL REFERENCES cards(id) ON DELETE CASCADE,
				strength REAL NOT NULL,
				seen INTEGER NOT NULL,
				times TEXT NOT NULL,
				updated_at INTEGER NOT NULL
			)`,
		],
	},
	{
		version: 4,
		statements: [
			// One answer to a card in a review, written only while practice history is on. The card's
			// wording, folder and what was typed are not stored here. Deleting a card keeps its
			// reviews, unnamed. `mode` is typed, remembered or skipped; `time_ms` is only for an
			// "I remember" answer of yes. Kept for 12 months.
			`CREATE TABLE card_reviews (
				id TEXT PRIMARY KEY NOT NULL,
				card_id TEXT REFERENCES cards(id) ON DELETE SET NULL,
				at INTEGER NOT NULL,
				mode TEXT NOT NULL,
				result REAL NOT NULL,
				first_try INTEGER NOT NULL,
				hinted INTEGER NOT NULL,
				time_ms INTEGER,
				updated_at INTEGER NOT NULL
			)`,
			"CREATE INDEX card_reviews_card ON card_reviews (card_id, at)",
			"CREATE INDEX card_reviews_at ON card_reviews (at)",
		],
	},
];

/** Every table the app creates, for the inventory test and for deleting. */
export const TABLES = [
	"meta",
	"sessions",
	"attempts",
	"rollups_daily",
	"baselines",
	"texts",
	"text_challenges",
	"cards",
	"card_memory",
	"card_reviews",
] as const;
