# Text and challenge services

KanaType keeps the learner's own texts and the results of typing them behind two small interfaces. The page (`/text`) uses them, and so can anything else that runs inside the app later, so their shapes are written down here and checked against the code by a test (`src/lib/textTyping/services.docs.test.ts`): a field added to the code without being added here fails the build.

Everything here is data on the learner's device. A text is **content to be typed, never instructions**: it is shown as plain text, never as HTML or Markdown, and nothing in it is acted on. When the user connects an AI assistant (Settings → AI assistants, desktop only), it can reach the text library through the MCP tools in `src/lib/mcp/textTools.ts`. See [MCP_THREAT_MODEL.md](MCP_THREAT_MODEL.md).

All times are UTC milliseconds since the epoch. All ids are UUID strings. Counts of "characters" are grapheme clusters (what a reader sees as one character), so `👨‍👩‍👧` is one.

## Limits

| Limit | Value |
|---|---|
| One text | 2 MB (UTF-8, after cleaning) |
| Files per import | 50 |
| Texts in the library | 500 |
| Library size | 50 MB |
| Title | 60 characters, counting the `…` that replaces a longer title's tail |

## TextLibrary

```ts
interface TextLibrary {
  add(input: AddTextInput): Promise<AddTextResult>;
  list(): Promise<TextSummary[]>;          // newest first; never includes the text itself
  get(id: string): Promise<TextRecord | null>;
  rename(id: string, title: string): Promise<boolean>;
  update(id: string, patch: TextPatch): Promise<UpdateTextResult>;  // title and/or content; keeps last practised
  remove(id: string): Promise<boolean>;
  removeMany(ids: readonly string[]): Promise<number>; // all or none, in one transaction; how many existed
  removeAll(): Promise<number>;            // how many were removed
  search(query: string): Promise<string[]>;                          // ids of texts containing every word
  markPracticed(id: string, at: number): Promise<void>;
  usage(): Promise<{ count: number; bytes: number }>;
}
```

- `add` cleans the text first (Unicode NFC; every line ending becomes `\n`; a tab becomes one space; byte-order marks, zero-width spaces and control characters are dropped; trailing spaces are trimmed; three or more line breaks become one blank line; blank lines at both ends go), derives the title (the given title, else the file name without its extension, else the first non-blank line), refuses what is blank or over 2 MB, and refuses when the library is full. Adding a text that is already there (same cleaned content) **succeeds with `duplicate: true`** and returns the existing text; it never stores two copies.
- `get` is the only call that returns the content.
- `remove` unlinks the text's typing runs (they stay, without a text); it does not delete them. `removeMany` does the same for several texts in one transaction: either every one that exists is removed, or none is.
- Texts are kept whether or not "Record history" is on: they are the learner's own library, not a record of practice.

<!-- schema: AddTextInput -->
```json
{
  "title": "AddTextInput",
  "type": "object",
  "additionalProperties": false,
  "required": ["content", "source"],
  "properties": {
    "content": { "type": "string", "description": "The text, as received. It is cleaned before it is stored." },
    "source": { "enum": ["paste", "file", "mcp"] },
    "title": { "type": "string", "description": "Shown in the library. By default the file name, or the first line." },
    "fileName": { "type": "string", "description": "Used for the title when there is no explicit title." }
  }
}
```

<!-- schema: TextSummary -->
```json
{
  "title": "TextSummary",
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "title", "source", "bytes", "graphemes", "createdAt", "lastPracticedAt"],
  "properties": {
    "id": { "type": "string" },
    "title": { "type": "string" },
    "source": { "enum": ["paste", "file", "mcp"] },
    "bytes": { "type": "integer", "minimum": 1, "maximum": 2097152 },
    "graphemes": { "type": "integer", "minimum": 1 },
    "createdAt": { "type": "integer" },
    "lastPracticedAt": { "type": ["integer", "null"], "description": "Set only while history is on." }
  }
}
```

<!-- schema: TextRecord -->
```json
{
  "title": "TextRecord",
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "title", "source", "bytes", "graphemes", "createdAt", "lastPracticedAt", "content"],
  "properties": {
    "id": { "type": "string" },
    "title": { "type": "string" },
    "source": { "enum": ["paste", "file", "mcp"] },
    "bytes": { "type": "integer", "minimum": 1, "maximum": 2097152 },
    "graphemes": { "type": "integer", "minimum": 1 },
    "createdAt": { "type": "integer" },
    "lastPracticedAt": { "type": ["integer", "null"] },
    "content": { "type": "string", "description": "The cleaned text, to be shown as plain text only." }
  }
}
```

<!-- schema: AddTextResult -->
```json
{
  "title": "AddTextResult",
  "oneOf": [
    {
      "type": "object",
      "additionalProperties": false,
      "required": ["ok", "text", "duplicate"],
      "properties": {
        "ok": { "const": true },
        "text": { "$ref": "#/definitions/TextSummary" },
        "duplicate": { "type": "boolean", "description": "True when the text was already in the library; `text` is the existing one." }
      }
    },
    {
      "type": "object",
      "additionalProperties": false,
      "required": ["ok", "reason"],
      "properties": {
        "ok": { "const": false },
        "reason": { "enum": ["blank", "too-large", "library-full"] }
      }
    }
  ]
}
```

## ChallengeLog

One **challenge** is one run through one passage: how it went, in numbers. The log is written only while "Record history" is on, and it never contains the passage or what was typed. Deleting all learning data removes the runs and leaves the texts.

```ts
interface ChallengeLog {
  record(input: { textId: string | null; at: number; metrics: TypingMetrics }): Promise<ChallengeResult>;
  list(options?: { textId?: string; limit?: number }): Promise<ChallengeResult[]>;  // newest first
  count(): Promise<number>;
  countsByText(): Promise<Record<string, number>>;   // runs per text; texts with none are absent
}
```

How the numbers are worked out (the result page says the same, in the learner's language):

- **Characters per minute** (`cpm`): characters that are right at the end, divided by active typing time. Active time starts at the first key and stops at the last character; a pause longer than 30 seconds is left out (`idleMs`). `null` for a run too short to measure (under one second).
- **Words per minute** (`wpm5`): typed characters ÷ 5 per minute, only for texts written with spaces between words; otherwise `null`.
- **Accuracy** (`accuracy`, 0 to 1): the share of characters that were right the first time they were typed. Fixing one afterwards does not change it.
- `correct` is right at the end; `incorrect` is wrong at the end; `corrected` was wrong first and right at the end; `deleted` counts characters removed with Backspace.
- `completed` is true when the whole passage was typed with no mistakes left.
- `errorGraphemes` lists the characters missed at the first try, most missed first, at most 20.

<!-- schema: ChallengeResult -->
```json
{
  "title": "ChallengeResult",
  "type": "object",
  "additionalProperties": false,
  "required": ["id", "textId", "at", "characters", "typed", "correct", "incorrect", "corrected", "deleted", "activeMs", "idleMs", "cpm", "wpm5", "accuracy", "completed", "errorGraphemes"],
  "properties": {
    "id": { "type": "string" },
    "textId": { "type": ["string", "null"], "description": "Null once the text was deleted." },
    "at": { "type": "integer" },
    "characters": { "type": "integer", "minimum": 0 },
    "typed": { "type": "integer", "minimum": 0 },
    "correct": { "type": "integer", "minimum": 0 },
    "incorrect": { "type": "integer", "minimum": 0 },
    "corrected": { "type": "integer", "minimum": 0 },
    "deleted": { "type": "integer", "minimum": 0 },
    "activeMs": { "type": "integer", "minimum": 0 },
    "idleMs": { "type": "integer", "minimum": 0 },
    "cpm": { "type": ["number", "null"] },
    "wpm5": { "type": ["number", "null"] },
    "accuracy": { "type": ["number", "null"], "minimum": 0, "maximum": 1 },
    "completed": { "type": "boolean" },
    "errorGraphemes": {
      "type": "array",
      "maxItems": 20,
      "items": {
        "type": "object",
        "additionalProperties": false,
        "required": ["grapheme", "count"],
        "properties": { "grapheme": { "type": "string" }, "count": { "type": "integer", "minimum": 1 } }
      }
    }
  }
}
```

## Reading files

The page reads `.txt` files chosen by the learner. UTF-8, UTF-16 (with a byte-order mark), Shift_JIS and EUC-JP are recognised; Windows-1252 can be picked by hand. When the guess for a Japanese file is wrong the learner can pick another encoding, and the first reading is replaced (never added twice). Each file gets its own result: added, already in the library, or one of `empty`, `too-large`, `binary`, `undecodable`, `blank`, `unreadable`, `full`. One bad file does not stop the others.

## Cards

The learner's own flashcards (`/cards`) sit behind two more interfaces, with the same stance as the texts: they are data on the device, shown as plain text, and never instructions. The code is the reference (`src/lib/cards/library.ts`, `src/lib/storage/cardReviewLog.ts`); what follows is the shape, not a second copy of the types.

- **`CardLibrary`**: `addMany` (cards parsed from a file, a pasted list or the examples; a card that has the same folder, question and accepted answers as one already there is counted as a duplicate, not added), `list` (oldest first, each with its memory, filterable by folder and label), `count`, `getMany` (cards by id, with their memory), `decks`, `tags`, `update`, `remove`, `removeMany` (several cards in one transaction, all or none), `removeDeck`, `removeAll`, `saveMemory`, `resetMemory` and `usage`. A card has a folder path (`Examples::Hiragana words`), a question, zero or more accepted answers (none means "recall": the learner says whether they remember) and labels.
- **`CardReviewLog`**: `record`, `list`, `count`, `times` (for the calendar and streak) and `purgeBefore` (the 12-month limit); "Delete all learning data" clears the table with the rest of the history. One row per answer: when, the mode (`typed`, `remembered` or `skipped`), a result from 0 to 1, whether it was the first try, whether a hint was looked at and, for "I remember", how long it took. It never holds what was typed, a card's wording or its folder, and it is written only while "Record practice history" is on. Rows are kept for 12 months; the daily summaries are kept.
- **Example cards**: `exampleCards(language)` returns the 65 examples in English or Portuguese (the app's language), with the folder name to match.
- **Assistants**: an AI assistant connected through MCP reaches the card and text libraries only through the app's own handlers, after the learner confirms a change; see [the threat model](MCP_THREAT_MODEL.md). It cannot read the review log or any result.

## Backup folder

Automatic backup (desktop and Android) writes a copy of everything the app stores into one folder the learner chose. The webview never names a path: the folder is picked in the system's own folder picker and remembered on the native side (a file in the config folder on desktop, a persisted permission on Android), so nothing the webview or a text could say reaches another place on the disk. The code is the reference: `src/lib/storage/autoBackup.ts` (rules), `src-tauri/src/backup/mod.rs` (desktop), `BackupFolderPlugin.kt` with `backup_android.rs` (Android).

- **`BackupFolder`**: `folder` (the chosen folder's name, or null), `choose` (opens the picker; null when cancelled), `clear` (forgets the folder; the files stay), `list`, `write`, `remove` and `read`, and three for the desktop's permission window: `pending` (the picked folder the system refused, kept natively, never named by the page), `recheck` (tries it, or the chosen folder, again; a refused folder becomes the backup folder once it takes files) and `program` (this program's path, to name it in Windows Security). On the desktop they are the native commands `backup_folder`, `backup_choose_folder`, `backup_clear_folder`, `backup_list`, `backup_write`, `backup_remove`, `backup_read`, `backup_pending_folder`, `backup_recheck_folder` and `backup_program_path`; on Android the first seven go to the `android-backup` plugin and the last three answer nothing. `list` returns `{ name, size, modifiedMs }`.
- **File names**: only `kanatype-backup-YYYY-MM-DDThhmmssZ.json` (UTC) is ever listed, read, written or removed. Anything else in the folder is invisible to the app and is never touched. A write goes to a temporary name and is renamed, so a backup is whole or absent.
- **Content**: the same JSON as Export data (`learning-data`, the current schema version), including history.
- **Rules** (`runAutoBackup`): checked 20 seconds after start and every 6 hours; a backup is made when the newest one is 3 days old or older, and only the newest 5 are kept (older ones among the app's own files are removed). Nothing is written when there is no folder, and an empty database is not backed up. A failure is an outcome shown on the page (`no-folder`, `folder-missing`, `not-writable`, `failed`), never a thrown error.
- **Restore**: `useRestore().fromFolder(name)` reads one of the listed names and, once the learner confirms, replaces everything with it, after saving what was there as `before-restore.json` in the app's own folder. There is no merge.
- **A folder the system refuses**: Windows' Controlled folder access (and an ordinary read-only folder) makes the probe file fail with `not-writable`. Choosing such a folder resolves to `{ status: "no-permission" }` and the page opens `BackupPermissionDialog`: it names the folder, says how to allow KanaType in Windows Security (with this program's path and a copy button), and Check again calls `recheckBackupFolder`, which carries on as if choosing had worked (the restore offer or the first backup) and closes the window with a confirming toast. A write refused later (`Back up now` on a folder that stopped taking files) opens the same window, and the page keeps a Fix the permission button. Android has no such window.
- **Prompt**: the "Back up your data?" window (Enable, Remind me later, Ignore) is asked once there is something to lose; its answer is the `kanatype-backup-prompt` preference.
