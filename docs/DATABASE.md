# The learning database

Desktop and Android keep the learner's texts, cards and (optionally) practice history in one SQLite file,
`kanatype.db`, opened through `tauri-plugin-sql` in the app's config folder (`app_config_dir()`; on Windows
`%APPDATA%\me.matuz.kanatype\`). The browser preview has no database: its cards and texts live in memory.

On Linux that folder is `$XDG_CONFIG_HOME/me.matuz.kanatype/`, normally `~/.config/me.matuz.kanatype/` (Tauri's
`app_config_dir()` for the identifier in `src-tauri/tauri.conf.json`; not yet confirmed on a Linux install).

Adaptive practice progress is **not** in this database. It's in `localStorage` (`kanatype-progress-v1`,
`src/lib/adaptive/storage.ts`).

## Code map

| File | Role |
| --- | --- |
| `src/lib/storage/sql.ts` | `SqlDriver`: a queue that runs one call at a time, plus `transaction()` (`BEGIN IMMEDIATE … COMMIT`/`ROLLBACK`) |
| `src/lib/storage/tauriSql.ts` | Opens the real database: the Rust command `open_learning_db` (`src-tauri/src/database/mod.rs`) builds it, then this talks to it through `@tauri-apps/plugin-sql` |
| `src/lib/storage/testDriver.ts` | The same `SqlDriver` over `bun:sqlite`, for tests (with `PRAGMA foreign_keys = ON`, like sqlx's default) |
| `src/lib/storage/schema.ts` | The migrations: an ordered list of `{ version, statements }` |
| `src/lib/storage/migrations.ts` | `migrate()`: runs each newer step and its `PRAGMA user_version` bump in **one** transaction |
| `src/lib/storage/database.ts` | Opens once, migrates, purges answers older than 12 months, and exposes a status (`newer`, `corrupt`, `failed`, `unreachable`) |
| `src/lib/storage/learningStore.ts` | Everything the app reads and writes: libraries, history, export, deletion |
| `src/lib/storage/databaseFiles.ts` | The database file and the files SQLite keeps next to it (`-wal`, `-shm`, `-journal`), which "delete everything" removes |
| `src/lib/storage/inventory.test.ts` | Fails when a table or column isn't listed in `docs/PRIVACY_INVENTORY.md` |

## Schema (version 4)

| Version | Tables | Purpose |
| --- | --- | --- |
| 1 | `meta`, `sessions`, `attempts`, `rollups_daily`, `baselines` | practice history (only written while "Record practice history" is on). `attempts` keeps raw answers for 12 months, and `rollups_daily` keeps the totals |
| 2 | `texts`, `text_challenges` | the learner's texts (always stored) and typing runs (history only) |
| 3 | `cards`, `card_memory` | the learner's flashcards (always stored) and how well each is known |
| 4 | `card_reviews` | individual card answers, for Results |

Conventions (the header comment of `src/lib/storage/schema.ts`): ids are UUID text, times are UTC epoch milliseconds, and every
row has `updated_at`. All queries are parameterised with `?`.

## Adding a migration

1. **Never edit a shipped step.** Users' databases already ran it, so a change there would make their
   schema differ from a fresh install's. Add a new object at the end of `migrations` in
   `src/lib/storage/schema.ts` with the next `version` number.
2. Put only plain SQL statements in `statements`. They run in order, inside one transaction, together with
   the `PRAGMA user_version` bump. If any of them fails, the whole step rolls back and the file stays at the
   previous version (`src/lib/storage/migrations.ts`).
3. SQLite `ALTER TABLE` is limited. To change a column, create the new table, copy, drop and rename, all
   inside the same step.
4. List every new table and column in `docs/PRIVACY_INVENTORY.md`. `src/lib/storage/inventory.test.ts` fails
   otherwise.
5. If export should include the new data, update `collect()` in `learningStore.ts` (used by `exportAll` and
   `exportReadable`) and the export tests.
6. Add a test that migrates a database at the previous version with data in it, and checks the data
   survives (see "upgrading keeps existing data" in `src/lib/storage/sql.test.ts`).
7. Add the new step's hash to `SHIPPED` in `src/lib/storage/schema.test.ts` in the release commit, once the step has shipped. That test hashes the statements of every shipped step and fails if one was edited or removed ("shipped migration steps are never edited"); it also checks the versions are 1..n with no gaps. Never change a hash that is already there.

An app that finds a database **newer** than it knows refuses to touch it (`MigrationError` kind `newer`),
so a downgrade never corrupts data.

## Transactions

`driver.transaction(work)` sends `BEGIN IMMEDIATE`, the statements and `COMMIT` as separate calls to the
plugin. Other calls wait in the driver's queue until the transaction is finished. That is only correct if every
one of those calls runs on the **same** SQLite connection. The plugin's own `load` command builds a default
pool (several connections), which doesn't promise that, so the app doesn't use it: the Rust command
`open_learning_db` (`src-tauri/src/database/mod.rs`) builds the pool itself with exactly one connection that
never expires, and registers it with the plugin. The webview then only calls the plugin's `execute`, `select`
and `close`, and `src/lib/storage/tauriSql.test.ts` fails if `tauriSql.ts` ever calls `load`.
