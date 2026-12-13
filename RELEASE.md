## New

- **Type your own text.** A new Text page: paste something or import `.txt` files (UTF-8, UTF-16, Shift_JIS and EUC-JP are recognised, with a picker if the letters look wrong), then type it back one passage at a time with any Japanese input method. You get characters per minute, accuracy at first try, fixed mistakes and the characters you missed most, with a note on how each number is worked out. Nothing to type yet? Try the three example texts: hiragana only, katakana only, and kanji with kana. Your texts stay on your device.
- **Your own cards.** A new Cards page for words you choose. Make cards with a question and an answer (or only a question), keep them in folders, and add many at once from a file, a pasted list or 65 example cards (in English or Portuguese, to match the app). Revise by typing the answer or saying whether you remember (Z and X answer from the keyboard, hold Tab for a hint), look through your cards one at a time, or edit them. There is no easy or hard button: how you answer decides how often a card comes back.
- **Results.** A new page for what your practice history says, in four tabs: Overview, Kana and kanji, Text and Cards. It shows time practised, accuracy over time, answer speed, a practice calendar and an optional daily streak, session length, practice by weekday, results by script and mode, your hardest and easiest characters, your typing runs and your card reviews. "What stands out" points out repeated mix-ups, weaker rows and changes against the period before, only when there is enough practice to be sure. Figures from too few answers are marked instead of guessed.
- **Optional practice history.** A Settings switch, off by default, keeps a private record of your answers on your device (when, which character, right or wrong, how long it took) for 12 months. Nothing is sent anywhere. A new Privacy and your data page shows what is stored and where, exports it as JSON or deletes it, and explains what to do if the file is ever damaged; practice is never affected.
- **AI assistants (desktop).** A new Settings section lets an assistant such as Claude, Claude Code or Cursor list, add, edit and delete your cards, and read, add and change your texts, with the old and new wording shown for your confirmation. It is off by default, and "Always allow changes" skips the confirmation if you trust the assistant. KanaType sends nothing over the network itself, and your practice history and results are never shared; the cards and texts an assistant reads do go to the AI service you use with it. A folded "What is this?" explains it. The easiest way is a short message to paste into your assistant (Claude Code, Codex, Gemini CLI, Cursor): it reads a guide KanaType writes on your computer and asks you before changing anything. For the others, a list (Claude Desktop, Claude Code, Cursor, VS Code, Codex CLI, Gemini CLI, or another) shows the exact steps and the text to copy.
- **Discord status (desktop).** Shows on your Discord profile that you are using KanaType and what kind of practice, for example "Practising kana · Typing". On by default, with a switch in Settings. It never shares a character, an answer, a text or your accuracy, and the scripts, the mode and the streak can be hidden separately.
- **KanaType Plus preview.** A page (Settings, About) with ideas for an optional paid add-on. Nothing is for sale yet and everything here stays free. A notice at the top of Settings and Results leads there, and you can close it. You can tell us which ideas you like with a prepared email that you read and send yourself.
- **Paired kana.** With Hiragana and Katakana both on, choose Paired to see each hiragana next to its katakana. Answer with the reading; a correct pair counts for both scripts.
- **Zoom on the desktop app.** Five zoom levels in Settings, also with Ctrl and + / −, and Ctrl+0 to reset.
- **Hold Tab to peek at the hint.** In typing mode on a computer, holding Tab shows the hint and releasing hides it. Shift+Enter skips the question.
- **Start page.** Choose the page KanaType opens on, for example the Reference as a quick lookup. Practice by default.
- **Copy the whole card.** A switch on the reference page makes tapping a card copy its level, readings and meanings with the character, for example "N5 万 まん, マン, ten thousand".
- **Update checks you control.** A Settings switch for checking at start, and a Check now button.
- **Keyboard hints you can hide.** Never shown on phones and tablets, and a switch hides them on a computer too. The shortcuts keep working.
- **Tips in the footer.** Short tips and encouragement instead of the GitHub link, which moved to Settings under About with links to bug reports, the data sources and supporting the project.
- **A proper 404 page** instead of a blank screen.

## Changed

- **The app is called KanaType.** The name had an extra "ta" that was never intended. The app, its window, the Android icon label and the download names (`KanaType_<version>_arm64.apk`) use it; your progress, history and settings are kept. It also has its official logo, the rising sun with a black か.
- **Redesigned Settings.** Grouped (General, Practice, Your data, Desktop app, About) under numbered headings, with a section list beside them on wide screens.
- **Wider layouts.** From about 1100 pixels wide, the practice page puts the prompt on the left and the controls and answer on the right. The reference page is wider and, with room, shows two consonant rows side by side.
- **A kana table laid out by consonant**, so ya yu yo, the small ゃ ゅ ょ っ and wa wo n always sit in the same place, and roomier kanji on the reference page (8 per row on a computer, 4 on a phone, with all readings and meanings).
- **Friendlier pages and keys.** Plain wording and a readable typeface on Text and Cards, "Add a card" and "Add many at once" open in a window, and keys named in the app (Tab, Shift+Enter, Ctrl and +, the number keys) appear as key caps.
- **Easier to move through your cards.** A slider, a box to type a card number, jumps of 10 (Up and Down), first and last (< and >), and Space or a tap hides or shows every answer. Card text size has smaller and larger buttons and is remembered.
- **One place to delete your learning data.** Reset progress is now Delete all learning data, in Privacy and your data. It clears the practice algorithm's progress and your history together, after a confirmation that says exactly what goes.
- **A stricter security policy.** The app refuses to load or run anything from outside itself, which matters now that you can bring your own text.
- **Clearer privacy wording.** The app says it contacts GitHub to check for updates; nothing about your progress is sent.
- **A quieter practice heading.** The title and headline stay, and the sentence under them goes.

## Fixes

- **A failed update check no longer says you are up to date.** With no connection, Settings now says it could not check, instead of "You have the latest version."
- **Portuguese reads correctly.** Counts follow the language ("1 cartão", "3 cartões", not "1 cartões"), and small kana are named and answered in Portuguese ("ya pequeno", "tsu pequeno"; "pequeno ya" and the English "small ya" are accepted too).
- **Answers given just before closing the window are kept.** With history on, the last seconds of answers were lost if you closed the app right away.
- **Skip right after a correct answer** no longer skips the next question too, and keeps your streak.
- **Changing the card text size while revising** works; the question was stuck at a small size.
- **Arrow keys on cards.** Right after picking a folder, the arrow keys and Space work on the cards instead of changing the folder.
- **Phones use their own scrollbar.** The red scrollbar is drawn only for a mouse.
- **Results in Portuguese on a narrow window.** The time-window buttons no longer push the page sideways at 360 pixels.
- **Narrow desktop windows.** The script toggles no longer sit under the menu and window buttons.
