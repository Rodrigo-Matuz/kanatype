## New

- **Multiple-choice mode.** Answer by picking from 4 options (2×2) or 9 (3×3) instead of typing. A wrong pick turns red and breaks the streak; the right one turns green and moves on.
- **Practice that adapts to you.** Characters you miss come back a little more often until they stick, in both typing and choice modes. Choosing from a grid never counts as knowing a character; only typing it right does. Progress stays on your device.
- **Reset progress** from the menu, with an explanation of what is stored and what a reset does.
- **Harder, fairer options.** Wrong options are look-alikes and near sounds (ぬ/め, シ/ツ, ka/ga), look-alike kanji meanings (from [similar-kanji](https://github.com/siikamiika/similar-kanji), MIT), and your own past mistakes, instead of random picks.
- **Copy from the reference.** Click or tap any kana or kanji to copy it; a toast confirms.
- **Phone-friendly layout.** One-row header with a menu, large tap targets for language, kanji settings and answer mode. On the reference page, the logo, name and tagline lead back to practice, and the page title is centred and easier to read.
- **In-app updates.** KanataType checks for a new version when it starts and shows it on the reference page with its release notes. Windows (setup.exe) and Linux AppImage installs update in place; Nix and `.deb` installs get the command or link to update their usual way.

## Changed

- **New Windows installer.** Windows builds now ship as a `setup.exe` (per-user, no admin prompt) instead of an `.msi`. Uninstall the old version before installing this one.
- **Linux AppImage.** Linux builds also ship as an AppImage, which can update itself.
- **Kanji practice is meaning-only.** The 140 curated romaji-reading questions were removed. Every kanji is now practised by its JLPT-aligned meaning.

## Fixes

- **Easier translations.** Adding a language no longer needs code changes: drop in its translation file (and, optionally, a kanji meanings file); the app finds it automatically. See "Help translate" in the README.
