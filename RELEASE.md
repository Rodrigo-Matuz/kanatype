## New

- **Your own cards.** A new Cards page: make cards with a front and a back (or only a front), group them in decks like Japanese::Food, add tags, and edit or delete them. Review and import are coming next.
- **A proper 404 page.** An address KanaType does not know now shows a page with a large 404 (the zero is the red sun), Japanese text and a Go back button, instead of a blank screen.
- **Choose the page KanaType opens on.** A new "Start page" setting lets the app open on any page, for example the Reference to use it as a quick lookup for kana and kanji. It is Practice by default.
- **Copy the whole card.** A new switch on the reference page makes tapping a card copy its level, readings and meanings together with the character, for example "N5 万 まん, マン, ten thousand". Off, as before, it copies just the character.
- **Discord status.** A switch in Settings (desktop only, on by default, so turn it off there if you prefer) shows on your Discord profile that you are using KanaType and what kind of practice, for example "Practising kana · Typing", with a "View on GitHub" button. It never shares a character, an answer, a text or your accuracy, and you can hide the scripts, the mode and the streak separately.
- **Results.** A new Results page shows what your practice history says: time practised, answers, accuracy, an accuracy chart, a practice calendar, results by script and answer mode, and your hardest and easiest characters. It shows only what was measured, marks figures from too few answers instead of guessing, and has a switch in Settings for a daily streak. A "What stands out" section points out repeated mix-ups, weaker kana rows, characters you now get right more often, and changes against the period before, only when there is enough practice to be sure; your typing runs from your own texts are summarised too. It needs "Record practice history" on.
- **Optional practice history.** In the desktop and Android apps, Settings has a new switch, off by default, that keeps a private record of your answers on your device (when, which character, right or wrong, how long it took) in a local database. Nothing is sent anywhere, and the privacy page lists every field. Results pages that use it come later. A new Privacy and your data page (in Settings) shows what is stored, where, how much space it uses, and lets you export it as a JSON file or delete it. If the history file is ever damaged, the same page explains what happened and lets you try again, save what can still be read, or start a new history; practice is never affected.
- **A wider layout for big windows.** From about 1100 pixels wide, the practice page puts the prompt on the left and the controls, answer and counts on the right, using the room instead of leaving it empty. Narrower windows, phones and zoomed-in windows keep the single column.
- **Keyboard hints you can hide.** Hints about keyboard shortcuts (hold Tab, number keys, Enter) never show on phones and tablets, and Settings has a switch to hide them on a computer too. The shortcuts keep working.
- **Paired kana.** With Hiragana and Katakana both on, choose Mixed (as before) or Paired, which shows each hiragana next to its katakana. Answer with the reading; a correct pair counts for both scripts.
- **Zoom on the desktop app.** Five zoom levels in Settings (level 2 is the usual size), also with Ctrl and + / −, and Ctrl+0 to reset. Your choice is remembered.
- **Hold Tab to peek at the hint.** In typing mode on a computer, holding Tab shows the hint and releasing hides it, without leaving the answer field. Shift+Enter skips the question.
- **Tips in the footer.** The practice page footer shows short tips, learning advice and encouragement instead of the GitHub link (now in Settings, under About). A new tip appears now and then; supporting the project is mentioned at most once per session.
- **About in Settings.** Links to the project on GitHub, bug reports and ideas, the data sources and licenses, and supporting the project.
- **Type your own text.** A new Text page: paste something or import `.txt` files (several at once; UTF-8, UTF-16, Shift_JIS and EUC-JP are recognised, and you can pick another encoding if the letters look wrong), then type it back one passage at a time. It works with any Japanese input method. You get characters per minute, accuracy at first try, how many mistakes you fixed, and the characters you missed most, with a note on how each number is worked out. Your texts stay on your device; with history on, each run is saved too, without the text itself, and the library lists each text's earlier runs.
- **Update checks you control.** Settings has a switch for checking for updates when the app starts, and a Check now button.

## Changed

- **The reference page uses wide screens.** It is wider, and when there is room the kana table shows two consonant rows side by side (a i u e o beside ka ki ku ke ko, ya yu yo beside the small ゃ ゅ ょ っ). On narrow screens it stays one row per line. The page is about a third shorter on a large monitor.
- **A redesigned Settings page.** Settings are now grouped (General, Practice, Your data, Desktop app, About) under numbered headings, with a section list beside them on wide screens and related options kept together.
- **Roomier kanji on the reference page.** Kanji now show 8 per row on a computer and 4 on a phone, every row grows to fit its tallest card, and each card shows all its readings and meanings.
- **The kana table is laid out by consonant.** Each consonant stays on one line (ta chi tsu te to), with empty spaces where a line has fewer characters, so ya yu yo, the small ゃ ゅ ょ っ and wa wo n always sit in the same place. Searching still shows a plain list.
- **New app icon.** KanaType has its official logo: the rising sun with a black か, on Windows, Linux, Android and the website.
- **The app is now called KanaType.** The name had an extra "ta" (KanataType) that was never intended. The app, its window, the Android icon label and the download file names (`KanaType_<version>_arm64.apk`) all use the new name; your progress, history and settings are kept.
- **One place to delete your learning data.** Reset progress moved from Settings to Privacy and your data, as Delete all learning data. It clears the practice algorithm's progress and, if you recorded one, your history together, after a confirmation that says exactly what goes.
- **A stricter security policy.** The app now refuses to load or run anything from outside itself (a content security policy), which matters now that you can bring your own text.
- **A quieter practice heading.** The practice page keeps its small title and headline, and drops the sentence under them.
- **Clearer privacy wording.** The app says it contacts GitHub to check for updates (nothing about your progress is sent).

## Fixes

- **Phones use their own scrollbar.** The red scrollbar is now only drawn for a mouse; on Android and iOS the page scrolls by touch with the system's thin scrollbar.
- **Narrow desktop windows.** In a very narrow window the script toggles (Hiragana, Katakana, Kanji) no longer sit under the menu and window buttons; they move to a row of their own.
- **Answers given just before closing the window are kept.** With history on, the last few seconds of answers were lost if you closed the app right away; closing now waits for them to be saved.
- **Skip right after a correct answer.** Pressing Skip while a correct answer was still showing no longer skips the next question too, and keeps your streak.
