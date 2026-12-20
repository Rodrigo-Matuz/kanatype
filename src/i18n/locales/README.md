# Translations

One JSON file per language. Everything the app says in its own words is in these files; nothing else needs
editing to translate it.

| File | Language |
|---|---|
| [`en.json`](en.json) | English. The reference: every other file must have exactly the same keys. |
| [`pt-BR.json`](pt-BR.json) | Português (Brasil) |

A file's name is its language code: `es.json`, `fr.json`, `de.json`, or a regional variant such as
`es-MX.json`. The app finds the files on its own, so **adding a language is adding a file**, with no code to
change.

You don't need to be a programmer. If any of this is confusing, [open an
issue](https://github.com/Rodrigo-Matuz/kanatype/issues) with your translations pasted in and they will be put
in place for you.

## Order

The lines of every file are sorted by key, so a new line has one obvious place. You don't have to do this
by hand: after adding or changing lines, run `bun run locales:sort` and it puts them in order (the check that
runs before a release fails on a file that is out of order). If you can't run it, send the file as it is and it
will be sorted for you.

## How a line works

```json
"practice.title": "Learn one character at a time.",
```

The left side is the **key**: never change it. The right side is the **text**: translate this.

```json
"practice.title": "Aprenda um caractere de cada vez.",
```

Keep the quotes and the comma at the end of the line. A quote inside a text is written `\"`, a line break
`\n`.

## Placeholders

Words in curly braces are filled in by the app. Keep them exactly as written (same spelling, same braces), and
move them wherever your sentence needs them:

```json
"results.tile.accuracy.sub": "Likely between {low}% and {high}%",
"results.tile.accuracy.sub": "Provavelmente entre {low}% e {high}%",
```

A translation with a missing, extra or renamed placeholder fails the check.

## Counts (plurals)

A text with a number can have one form per case:

```json
"text.library.meta": "{characters, plural, one {# character} other {# characters}} · added {date}",
```

- `#` is the number; `{characters, plural, ...}` is the name the app uses, so keep it.
- The branch is chosen by **your language's own plural rules** (`one`, `few`, `many`, `other`, and so on), so use
  the branch names your language needs. `=0 {...}` matches exactly zero.
- `other` is **required** in every plural. It is the fallback.
- The text inside a branch can contain other `{placeholders}`; keep those too.

## Add a language (example: Spanish)

1. Copy `en.json` to `es.json` in this folder and translate every text on the right-hand side. Keep every key,
   even if a text stays the same. Translate the language's own name too; it is what the language picker shows:

   ```json
   "app.language.name": "Español",
   ```

2. (Optional) Kanji meanings are separate from the interface text. Without them the whole interface and kana
   practice work in your language, but kanji questions are not asked in it. Add
   `src/data/jlpt/es-meanings.json` in the same shape as
   [`pt-meanings.json`](../../data/jlpt/pt-meanings.json): each kanji, then its meanings, most common first.
   Only use meanings you are sure of, or from a source whose licence allows it, and name the source in your
   pull request.

3. Check your work, if you can run commands:

   ```sh
   bun install
   bun run check:translations   # registers the language; checks every key and placeholder
   bun test
   bun run dev                  # open the app and pick your language
   ```

   This also rewrites [`../locales.generated.ts`](../locales.generated.ts), the list of languages. Commit it
   with your files. It is generated: don't edit it by hand. If you can't run the commands, just open the pull
   request; the automatic checks run them and will say what to fix.

## What the check rejects

| Message | Cause |
|---|---|
| `Missing translation keys: a.b` | The key is in `en.json` but not in your file. |
| `extra keys: a.b` | The key is in your file but not in `en.json` (a typo, or a key that was removed). |
| `Placeholder mismatch in a.b` | The `{names}` differ from the English text. |
| `Plural without an "other" branch in a.b` | A plural has no `other {...}`. |
| `Catalog names must be language codes` | The file isn't named like `es.json` or `pt-BR.json`. |

Romaji answers (`ka`, `shi`) are not translated: they are the same in every language.

## For developers

- `scripts/locales.ts` scans this folder and `src/data/jlpt/*-meanings.json` and writes
  `src/i18n/locales.generated.ts`. `bun run dev`, `bun run build` and `bun run check:translations` refresh it,
  and a test fails if it is out of date.
- `src/i18n/translation.ts` has `validateCatalog` and the message formatter. `TranslationKey` is
  `keyof` `en.json`, so TypeScript rejects a key in the code that `en.json` doesn't have.
- Adding a user-visible string means adding its key to **every** file here, in the same change.
