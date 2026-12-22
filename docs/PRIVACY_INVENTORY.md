# Privacy inventory

What KanaType stores on the device and what it sends over the network, with the code that does it. The privacy wording in the app and the README must match this file, and `src/lib/core/privacyInventory.test.ts` fails when a new storage key appears in the code without an entry here.

There are no accounts, no analytics and no tracking.

## Stored on the device (`localStorage`)

| Key | Holds | Written by |
|---|---|---|
| `kanatype-progress-v1` | The adaptive practice model: per character, how well it is known, last-seen times and the wrong answers given; with speed tracking on, average answer times | `src/lib/adaptive/storage.ts` |
| `kanatype-practice-selection` | JLPT level and scope for kanji practice | `src/lib/core/preferences.ts` |
| `kanatype-answer-settings` | Typing or multiple choice, the number of choices, and what a kanji question asks for (meaning, or the reading in romaji, hiragana or katakana) | `src/lib/core/preferences.ts` |
| `kanatype-language` | The chosen language | `src/i18n/LanguageProvider.tsx` |
| `theme` | Light, dark or system | `next-themes` (`src/components/system/ThemeProvider.tsx`) |
| `kanatype-window-buttons` | Whether the desktop window buttons are shown | `src/lib/core/preferences.ts` |
| `kanatype-auto-update` | Whether the app checks for updates by itself (absent means yes) | `src/lib/core/preferences.ts` |
| `kanatype-record-history` | Whether practice is recorded in the history database (absent means no; see the database section below) | `src/lib/core/preferences.ts` |
| `kanatype-backup-prompt` | Your answer to the "Back up your data?" question (desktop and Android): "remind me later" with the time to ask again, or "ignore". Absent while it has not been asked or once a backup folder is chosen | `src/lib/core/preferences.ts` |
| `kanatype-history-created` | Whether the history database has been created on this device (absent means no) | `src/lib/core/preferences.ts` |
| `kanatype-results-streak` | Whether Results shows the daily streak (absent means no) | `src/lib/core/preferences.ts` |
| `kanatype-start-page` | The page the app opens on (absent means Practice) | `src/lib/core/preferences.ts` |
| `kanatype-adaptive` | How hard adaptive practice leans on mistakes: `aggressive` (absent means normal) | `src/lib/core/preferences.ts` |
| `kanatype-motion` | How much the app animates: `none`, `reduced` or `full` (absent means follow the system's reduced-motion setting) | `src/lib/core/preferences.ts` |
| `kanatype-reference-copy-all` | Whether tapping a reference card copies the whole card (absent means no) | `src/lib/core/preferences.ts` |
| `kanatype-practice-size` | How large the practice character is (absent means normal) | `src/lib/core/preferences.ts` |
| `kanatype-appearance` | Your own colours and corners (absent means the app's look) | `src/lib/core/preferences.ts` |
| `kanatype-appearance-vars` | The colours worked out from that choice, so they apply before the first paint | `src/lib/appearance/apply.ts` |
| `kanatype-text-size` | How large a text being typed is (absent means normal) | `src/lib/core/preferences.ts` |
| `kanatype-card-size` | How large card text is shown when looking through or revising cards (absent means normal) | `src/lib/core/preferences.ts` |
| `kanatype-mcp` | Whether AI assistants may connect to the app (absent means no; desktop app only) | `src/lib/core/preferences.ts` |
| `kanatype-mcp-always-allow` | Whether changes an assistant asks for are made without a confirmation (absent means no) | `src/lib/core/preferences.ts` |
| `kanatype-plus-notice` | The app version for which the KanaType Plus notice at the top of Settings and Results was closed (absent means not closed) | `src/lib/core/preferences.ts` |
| `kanatype-discord` | Whether the Discord status is shown (`on`; absent means no; desktop app only) | `src/lib/core/preferences.ts` |
| `kanatype-discord-mode` | Whether the Discord status names the scripts and answer mode (absent means yes) | `src/lib/core/preferences.ts` |
| `kanatype-discord-streak` | Whether the Discord status shows the answers-in-a-row count (absent means no) | `src/lib/core/preferences.ts` |
| `kanatype-text-length` | How much of a text one typing run covers (absent means about 300 characters) | `src/lib/core/preferences.ts` |
| `kanatype-text-lines-as-spaces` | Whether line breaks in a text are typed as spaces (absent means Enter) | `src/lib/core/preferences.ts` |
| `kanatype-keyboard-hints` | Whether hints about keyboard shortcuts are shown (absent means shown; never shown on touch screens) | `src/lib/core/preferences.ts` |
| `kanatype-kana-mode` | Whether hiragana and katakana are practised mixed or as pairs (absent means mixed) | `src/lib/core/preferences.ts` |
| `kanatype-zoom` | The desktop zoom level, 1 to 5 (absent means the normal size) | `src/lib/core/preferences.ts` |
| `kanatype-zoom-factors` | Development only: other zoom factors to try (ignored in production builds) | `src/lib/core/preferences.ts` |
| `kanatype-update-seen` | The last version whose update notice was shown | `src/lib/update/updater.ts` |
| `kanatype-update-preview` | Development only: fakes an update to preview the update screens (not in production builds) | `src/components/update/UpdateProvider.tsx` |

## Stored on the device (other files)

| File | What it holds | When it is written |
|---|---|---|
| `mcp-token` (in the app's data folder) | A random key that lets an AI assistant's helper talk to the running app. No personal data | Each time "Let AI assistants connect" is switched on, and at start-up while it is on; the old key stops working. Deleted when it is switched off and when the app quits |
| `kanatype-assistants.md` (in the app's data folder) | A short guide for an AI assistant: how to start KanaType's assistant connection, with the program's path on this computer. No key, no personal data | When "Copy message" is shown in Settings, AI assistants ("Ask your assistant to do it"); removed when "Let AI assistants connect" is switched off |
| `mcp.sock` (Linux; in `kanatype/` under the user's runtime folder, or in the app's data folder when there is none) | The local socket AI assistants' helper connects to. A socket holds no data; the folder is closed to other users (mode 0700) and the helper checks the app runs as the same user before sending anything. On Windows the same job is done by a named pipe limited to the user, which is not a file | Created while "Let AI assistants connect" is on; removed when it is switched off or the app quits |
| `before-restore.json` (in the app's config folder, beside the database) | Everything the app held when you last restored a backup (your texts, cards and history, in the same format as Export data), so you can go back by restoring it | Each time you restore a backup, replacing the previous copy. Deleted by "Delete all learning data" |
| `backup-folder.txt` (in the app's config folder, beside the database; desktop) | The path of the backup folder you chose under Automatic backup. No other data | When you choose or change the folder. Deleted when you stop automatic backup. Not touched by "Delete all learning data" |
| `kanatype-backup-YYYY-MM-DDThhmmssZ.json` (in the folder **you** chose; desktop and Android) | A full copy of your texts, cards and recorded history, in the same format as Export data | Only after you choose a folder: when the app starts and every 6 hours while it runs, if the newest copy is 3 days old or older, and when you press Back up now. Nothing is written if there is nothing stored. The 5 newest are kept and older ones are deleted. KanaType only writes, reads and deletes files with exactly this name pattern in that folder. The copies stay when you uninstall KanaType or delete your data, and if a service such as OneDrive syncs the folder, that service uploads them |
| Backup folder choice (Android: the app's private preferences, in a file named kanatype-backup-folder) | Which folder you chose under Automatic backup, as the address Android's folder picker gave, and Android's own record that KanaType may use that one folder (given back when you stop automatic backup or choose another folder). Not included in Android's cloud backup or device transfer, which are off for KanaType | When you choose or change the folder |

The list of recent assistant requests in Settings is kept in memory only and is gone when the app closes.

## Stored on the device (SQLite database `kanatype.db`)

Only the desktop and Android apps have this database. Your texts and cards are always kept there. Practice history (sessions, answers, daily totals, typing runs and card reviews) is written only while **Record practice history** is on in Settings (off by default). It lives in the app's own data folder: `%APPDATA%\me.matuz.kanatype\` on Windows, `~/.config/me.matuz.kanatype/` on Linux, and the app's private storage on Android. When you uninstall from Android's Settings (Android 10 and later), Android asks whether to keep the app's data. **Backups:** Android's cloud backup and device-to-device transfer are switched off for KanaType, so this data is not copied to your Google account or to a new phone. The code is in `src/lib/storage/`; each table and every column is listed here, and `src/lib/storage/inventory.test.ts` fails when one is missing.

| Table | Columns | Purpose |
|---|---|---|
| `meta` | `key`, `value` | When history started, and whether the baselines below were taken |
| `sessions` | `id`, `kind`, `started_at`, `ended_at`, `active_ms`, `scripts`, `kana_mode`, `format`, `jlpt_level`, `jlpt_scope`, `language`, `platform`, `answered`, `first_try_correct`, `best_streak`, `updated_at` | One run of continuous practice: when, how long, with which settings, and its totals. Used for practice time and streaks in Results |
| `attempts` | `id`, `session_id`, `at`, `prompt_key`, `shown_as`, `format`, `outcome`, `first_try`, `wrong_count`, `wrong_labels`, `hinted`, `response_ms`, `active_ms`, `updated_at` | One finished question: which character, how it was shown, right or wrong, wrong answers given (up to 3, 32 characters each), whether a hint was used, how long it took. Kept for 12 months. Used for accuracy, hardest and easiest characters, confusions and answer speed |
| `rollups_daily` | `day`, `shown_as`, `format`, `answered`, `first_try_correct`, `skipped`, `hinted`, `active_ms`, `response_ms_sum`, `response_count`, `updated_at` | Totals per day, kept for ever. Used for charts and the practice calendar |
| `baselines` | `prompt_key`, `seen`, `lapses`, `confusions`, `seeded_at` | What the adaptive model already knew per character before history was recorded (no dates, labelled as such in Results) |
| `texts` | `id`, `title`, `source`, `content`, `bytes`, `graphemes`, `created_at`, `last_practiced_at`, `updated_at` | Your own texts for typing practice (pasted or imported from files you choose), exactly as stored. Kept whether or not history is recorded; only Delete text library removes them. `last_practiced_at` is only filled in while history is on |
| `text_challenges` | `id`, `text_id`, `at`, `characters`, `typed`, `correct`, `incorrect`, `corrected`, `deleted`, `active_ms`, `idle_ms`, `cpm`, `wpm5`, `accuracy`, `completed`, `error_graphemes`, `updated_at` | One typing run through a passage, written only while history is on: how many characters, how many were right or wrong, how long it took, speed, and the characters of the passage you most often got wrong the first time (up to 20, with counts). The text you typed is not kept here. Deleting a text keeps its runs but unlinks them |
| `cards` | `id`, `deck`, `front`, `answers`, `tags`, `content_key`, `created_at`, `updated_at` | Your own flashcards (typed in or imported from files you choose), exactly as stored: the front, the accepted answers, the deck path and tags. Kept whether or not history is recorded; only deleting cards removes them |
| `card_memory` | `card_id`, `strength`, `seen`, `times`, `updated_at` | How well each card is known: a number from 0 to 1, how many times you answered it, and how long your last few "I remember" answers took (milliseconds). Cleared by Delete all learning data; the cards stay |
| `card_reviews` | `id`, `card_id`, `at`, `mode`, `result`, `first_try`, `hinted`, `time_ms`, `updated_at` | One answer to a card in a review, written only while history is on: when, whether you typed the answer, said "I remember" or skipped, a score from 0 to 1, whether it was the first time that card came up in the review, whether a hint was looked at, and for an "I remember" yes how long it took (milliseconds). The card's wording, its folder and what you typed are not kept here. Kept for 12 months; deleting a card keeps its reviews but unlinks them. Cleared by Delete all learning data |

Not recorded: what you typed beyond the wrong-answer summary, keystroke timings, device identifiers, location. Ids are random UUIDs and times are UTC milliseconds.

## Sent over the network

| What | When | To | Data sent | Code |
|---|---|---|---|---|
| Update check (desktop) | A few seconds after start-up, unless turned off in Settings, and when the user taps Check now | GitHub Releases (`latest.json`) | The request itself: IP address, app version and platform in the request | `src/lib/update/native.ts`, `src/components/update/UpdateProvider.tsx` |
| Update check (Android) | The same | GitHub Releases (`mobile.json`) | The same | `src/lib/update/android.ts` |
| Update download | Only after the user taps Update | GitHub Releases | The same | `src/lib/update/*` |
| Discord status (desktop) | Whenever the desktop app is open and "Discord status" is on in Settings (it is off by default), and only to the Discord app running on the same computer (a local connection, not the internet from here; Discord then shows it on your profile to your Discord contacts) | The Discord desktop app | A short text such as "Practising kana · Typing" or "Studying custom cards" (the page only, never a card, deck or answer), the scripts and mode if allowed, the streak if allowed, the time the session started and a "View on GitHub" button. Never a character you were asked, an answer, a text, its title, your accuracy or your language | `src/lib/discord/payload.ts`, `src-tauri/src/discord/mod.rs` |
| AI assistants (desktop) | Only while "Let AI assistants connect" is on in Settings (it is off by default), and only when an assistant you set up asks | The assistant's own program on the same computer, through a local connection (a named pipe or Unix socket, never a network port); the assistant then passes what it read to the AI service you use with it | The question, accepted answers, folder and labels of the cards it lists; the titles, lengths and full content of your texts when it asks to read them (and the wording it asks to change); and the changes it asks for (which you confirm unless "Always allow changes" is on). Never how well a card is known, when a text was practised, practice history or results | `src-tauri/src/mcp/`, `src/lib/mcp/`, `src/components/mcp/` |
| "I'm interested" email (KanaType Plus page) | Only when the user opens that window and presses Write the email or a Copy button | The user's own mail app, which the user then sends from | Nothing from the app: the message is shown in full in the window, built from the ideas the user ticks (and, for "KanaType in my language", the language the user types), and the user reads, changes and sends it | `src/lib/plus/contact.ts`, `src/components/plus/InterestDialog.tsx`, `src/components/contact/MailActions.tsx` |
| "Contact me" and "Ask for my language" email (Settings > About and Settings > Language, every build) | Only when the user opens that window and presses Write the email or a Copy button | The user's own mail app, which the user then sends from | Nothing from the app: the message is shown in full in the window and the user reads, changes and sends it. It holds only what the user chose: a topic, the text they typed, the language they asked for and, if they tick the box (on by default only for a problem), the KanaType version and the kind of system (Windows, Linux, macOS, Android or web) | `src/lib/contact/message.ts`, `src/components/contact/ContactDialog.tsx`, `src/components/contact/MailActions.tsx` |
| Links | Only when the user opens one | The default browser | Nothing from the app | `src/lib/platform/openExternal.ts` |

No learning data (answers, progress, settings) is part of any request, except that an AI assistant you connected may read the content of your cards, as described above. Nothing else is sent.
