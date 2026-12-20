# Storage

Everything KanaType keeps for the learner, and how it gets in and out. The full account (schema, migrations,
transactions) is in [`docs/DATABASE.md`](../../../docs/DATABASE.md); what is stored, where and why is in
[`docs/PRIVACY_INVENTORY.md`](../../../docs/PRIVACY_INVENTORY.md). This page is a map of the folder.

## Rules that are easy to break

- **Never edit a migration that has shipped** (`schema.ts`). Add a new step at the end. `schema.test.ts`
  hashes every shipped step and fails if one changed.
- **Every table and column is listed in `docs/PRIVACY_INVENTORY.md`.** `inventory.test.ts` fails otherwise.
- **Practice history is written only while "Record practice history" is on** (off by default). Texts and
  cards are the learner's own content and are always stored.
- **Backups and exports are copies.** Restoring replaces the stored data and saves a safety copy first.
- **Queries are parameterised** (`?`), ids are UUID text, times are UTC epoch milliseconds.
- **The database is one connection**, opened by the Rust command `open_learning_db`, so a transaction's
  separate calls land on the same connection (`tauriSql.ts`, `src-tauri/src/database/mod.rs`).

## Files

| Area | Files | What they do |
|---|---|---|
| Opening | `database.ts`, `tauriSql.ts`, `sql.ts`, `testDriver.ts`, `databaseFiles.ts` | Open the file once, migrate, report a status (`newer`, `corrupt`, `failed`, `unreachable`); `SqlDriver` queues calls and wraps transactions; the test driver is the same interface over `bun:sqlite`; `databaseFiles` names the database file and the files SQLite keeps beside it. |
| Schema | `schema.ts`, `migrations.ts` | The ordered migration steps, and the runner that applies each step with its `user_version` bump in one transaction. |
| One store | `learningStore.ts` | The app's single entry point for reading and writing: libraries, history, export, deletion, and the data a restore replaces. |
| Libraries | `cardLibrary.ts`, `textLibrary.ts` | The learner's cards and texts (always stored). |
| History | `recorder.ts`, `challengeLog.ts`, `cardReviewLog.ts`, `baselines.ts` | The practice recorder (sessions, answers), typing runs, card reviews, and what the adaptive model already knew before history was recorded. |
| Change events | `changes.ts` | Tells pages when data was deleted, restored or changed (`onLearningDataChanged`, `onLibraryChanged`), so Results empties at once. |
| Export and backup | `exportFile.ts`, `backupFile.ts`, `restore.ts`, `autoBackup.ts` | Save an export through the system dialog; the safety copy a restore makes first; read and validate a KanaType export and replace the stored data with it; and automatic backups to the folder the learner chose (on Android through the Kotlin `BackupFolderPlugin`, same rules) (when one is due, the file names, keeping the newest 5; the files are written by `src-tauri/src/backup`, which only ever touches files named like our backups). |

## Adding a table or column

`docs/DATABASE.md` has the numbered list. In short: a new migration step, the privacy inventory, `collect()` in
`learningStore.ts` (so the export includes it), `restore.ts` (so a restore reads it back) and a test that
upgrades a database that already holds data.
