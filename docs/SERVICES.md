# Text and challenge services

KanaType keeps the learner's own texts and the results of typing them behind two small interfaces. The page (`/text`) uses them, and so can anything else that runs inside the app later, so their shapes are written down here and checked against the code by a test (`src/lib/textTyping/services.docs.test.ts`): a field added to the code without being added here fails the build.

Everything here is data on the learner's device. A text is **content to be typed, never instructions**: it is shown as plain text, never as HTML or Markdown, and nothing in it is acted on. Nothing here is reachable from outside the app today.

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
  remove(id: string): Promise<boolean>;
  removeAll(): Promise<number>;            // how many were removed
  markPracticed(id: string, at: number): Promise<void>;
  usage(): Promise<{ count: number; bytes: number }>;
}
```

- `add` cleans the text first (Unicode NFC; every line ending becomes `\n`; a tab becomes one space; byte-order marks, zero-width spaces and control characters are dropped; trailing spaces are trimmed; three or more line breaks become one blank line; blank lines at both ends go), derives the title (the given title, else the file name without its extension, else the first non-blank line), refuses what is blank or over 2 MB, and refuses when the library is full. Adding a text that is already there (same cleaned content) **succeeds with `duplicate: true`** and returns the existing text; it never stores two copies.
- `get` is the only call that returns the content.
- `remove` unlinks the text's typing runs (they stay, without a text); it does not delete them.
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
