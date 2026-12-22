<div align="center">

**English** · [Português (Brasil)](README.pt-BR.md)

<img src="assets/icon.png" width="112" alt="The KanaType icon: the katakana ka over a red sun">

# KanaType

**Learn and practise Japanese kana and JLPT kanji, one character at a time.**

A clean, focused app for **Hiragana**, **Katakana** and **JLPT-aligned kanji**, with your own texts and flashcards.<br>
Available for **Windows**, **Linux** and **Android**, in **English** and **Brazilian Portuguese**.

[![Latest release](https://img.shields.io/github/v/release/Rodrigo-Matuz/kanatype?style=flat-square&color=2ea44f)](https://github.com/Rodrigo-Matuz/kanatype/releases/latest)
[![Downloads](https://img.shields.io/github/downloads/Rodrigo-Matuz/kanatype/total?style=flat-square&color=blue)](https://github.com/Rodrigo-Matuz/kanatype/releases)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow?style=flat-square)](#license)
![Platforms](https://img.shields.io/badge/Windows%20%7C%20Linux%20%7C%20Android-lightgrey?style=flat-square)
![Languages](https://img.shields.io/badge/EN%20%7C%20PT--BR-informational?style=flat-square)

[**Download**](#installation) ·
[**Features**](#features) ·
[**Help translate**](#help-translate) ·
[**Roadmap**](#roadmap) ·
[**Support**](#support-the-project)

</div>

Built with **Tauri 2**. Practice, your texts and cards, and your progress work offline and stay on your device: no accounts, analytics or tracking. The optional Discord status (desktop only, off until you switch it on in Settings) tells your Discord contacts that you are practising, and never shares characters, answers, texts or scores.

---

## Preview

<p align="center">
  <img src="assets/screenshots/desktop-practice-paired-light.png" width="49%" alt="Paired kana practice on the desktop app: each hiragana shown next to its katakana, light theme">
  <img src="assets/screenshots/desktop-cards-dark.png" width="49%" alt="Revising your own cards: a katakana word answered correctly, dark theme">
</p>
<p align="center">
  <img src="assets/screenshots/desktop-reference-light.png" width="49%" alt="Character reference with the kana table laid out by consonant, light theme">
  <img src="assets/screenshots/desktop-settings-dark.png" width="49%" alt="Settings, grouped into General, Practice, Your data, AI assistants, Desktop app and About, dark theme">
</p>
<p align="center">
  <img src="assets/screenshots/desktop-text-light.png" width="49%" alt="Typing one of your own texts, with the typed part marked, light theme">
  <img src="assets/screenshots/desktop-results-dark.png" width="49%" alt="Results: daily streak, time practised, answers, typing runs, card reviews and a practice calendar, dark theme">
</p>
<p align="center">
  <img src="assets/screenshots/mobile-practice-dark.png" width="24%" alt="Hiragana typing practice on a phone, dark theme">
  <img src="assets/screenshots/mobile-choice-pt-light.png" width="24%" alt="Kanji multiple choice in Portuguese on a phone, light theme">
  <img src="assets/screenshots/mobile-cards-light.png" width="24%" alt="Revising your own cards on a phone, light theme">
  <img src="assets/screenshots/mobile-results-dark.png" width="24%" alt="Results on a phone, dark theme">
</p>

---

## Download

| Platform | Get it | Updates |
| --- | --- | --- |
| **Windows** | `*-setup.exe` (64-bit) | Inside the app |
| **Linux** (x86_64) | AppImage | Inside the app |
| **Linux** (x86_64) | `.deb`, `.rpm` | Notice when a new version is out |
| **NixOS** | [Flake / Home Manager](#nixos--home-manager-x86_64-linux) | Notice when a new version is out |
| **Android** (7.0 or newer, 64-bit ARM) | `*_arm64.apk` | Inside the app |

<p align="center">
  <a href="https://github.com/Rodrigo-Matuz/kanatype/releases/latest">
    <img src="https://img.shields.io/badge/Download-Latest%20Release-2ea44f?style=for-the-badge&logo=github&logoColor=white" alt="Download the latest release">
  </a>
</p>

Detailed steps are in [Installation](#installation).

---

## Features

### Practice

- **Kana and kanji**: Practise Hiragana, Katakana and Kanji, individually or combined; one tap on **All** selects every script
- **Paired kana**: With Hiragana and Katakana both on, choose **Paired** to see each hiragana next to its katakana and answer with the shared reading. A correct pair counts for both scripts
- **Two answer modes**: **Type** the romaji reading of a kana, or **Choose** from a 2×2 or 3×3 grid. Hints, skips, counts and streaks work in both
- **Adaptive practice**: A small algorithm notes which characters you miss or mix up, brings them back more often until they stick (an **Aggressive** setting brings a miss back almost at once, until you get it right on the first try), and offers look-alike options in choice mode. It works quietly in the background; only a first-try typed answer counts as really knowing a character
- **Kanji answers**: For kanji, a **Kanji answer** menu picks what you are asked: the meaning, or the reading in romaji, hiragana or katakana. It works the same way when typing and in the 2×2 and 3×3 grids, and readings need no translation, so every kanji of a level is available in Portuguese too
- **JLPT levels**: Practise N5 through N1 kanji, one level at a time (**N3 only**) or cumulatively (**Through N3** = N5 + N4 + N3)
- **Track speed**: Switch it on when you want to concentrate, and what you answer slowly compared with your own usual time comes back more often. It is off each time the app opens, and turns off after a minute with no answer
- **Text size**: Make the practice character, a card or a typed passage smaller or larger with **A−** and **A+**

### Reference and your own content

- **Character reference**: All 2,211 kanji plus the kana, searchable by character, reading, meaning or N-level. Tap a tile to copy its character, or, with a switch in Settings, its level, readings and meanings too
- **Type your own text**: Paste a text or import `.txt` files (UTF-8, UTF-16, Shift_JIS and EUC-JP are recognised) and type it back one passage at a time, with any Japanese input method. You get characters per minute, accuracy at first try and the characters you miss most. A search box finds a text by title or by words inside it. Three example texts (hiragana only, katakana only, and kanji with kana) are there to try. You can also ask an AI for one: say what it is about, pick the length and which characters it may use (hiragana, katakana, kanji, in any mix), copy the ready prompt and paste the answer back
- **Your own cards**: Make cards with a question and an answer, keep them in folders, import them from a file or a pasted list, and revise them by typing the answer or saying whether you remember it. How you answer decides when a card comes back; there is no easy or hard button. You can also describe the cards you want, copy a ready prompt, paste it into any AI assistant and paste its answer back. 65 example cards come in English or Portuguese. A search on the **Edition** tab finds cards by question, answer or folder, and filters them by label

### Progress and privacy

- **Results**: A page that shows only what was measured: time practised, accuracy, a practice calendar, results by script and mode, answer speed, your hardest characters, typing runs and card reviews, in four tabs. Figures from too few answers are marked instead of guessed. It needs the optional **Record practice history** switch
- **Your data stays yours**: Practice history is off by default and kept in a local database on your device; a Privacy and your data page lists every field, exports it as JSON and deletes it. On desktop and Android you can also choose a folder for automatic backups (a copy every 3 days, the newest 5 kept, written only there and only after you choose it); if Windows protects the folder you pick (Controlled folder access), KanaType explains how to allow it and checks again. The app contacts GitHub only to check for updates, and you can switch that off. See the [privacy inventory](docs/PRIVACY_INVENTORY.md)

### Integrations (desktop)

- **AI assistants (off by default)**: Let an assistant such as Claude, Claude Code, Cursor or Codex list, add, edit and delete your cards and your texts, through a local connection (MCP). Each change is confirmed in the app (unless you switch on **Always allow changes**), and your history and results are never exposed. Settings gives a short message to paste into your assistant, or the exact steps for each one. See the [threat model](docs/MCP_THREAT_MODEL.md)
- **Discord status (off by default)**: Shows that you are using KanaType and the kind of practice, never a character, answer, text or score; each part can be hidden

### Everyday comfort

- **English / Brazilian Portuguese**: In Portuguese, kanji meaning questions take Portuguese answers, small kana are named in Portuguese (`ya pequeno`) and counts read correctly (`1 cartão`, `3 cartões`). Meaning answers and searches ignore accents (`ideia` matches `idéia`)
- **Appearance**: Choose your own accent colour, the background and card colours for light and dark mode, and square, soft or round corners. Colours are adjusted when needed so text stays readable
- **Settings**: Language, theme (light, dark or system), appearance, start page, motion, adaptive practice, update checks, privacy and your data, a way to write to the developer (an email you read before it is sent), links to the project, and on desktop the window buttons, zoom, keyboard hints and the Discord and AI assistant switches, each with a short explanation
- **Motion**: The app animates with the [Motion](https://motion.dev) library: pages and windows coming in, the answer shaking or popping, a caret sliding along the text you type, a smooth change between light and dark, the Presentation page's cards sliding in from the side they lie on, and more. Settings has three levels: **No motion**, **Reduced motion** (only the main things, and only fades) and **Full motion**. Until you choose, it follows your system's reduced-motion setting
- **In-app updates**: The Windows installer, the AppImage and the Android app update themselves; other installs get a notice
- **Desktop**: A two-column layout on wide windows (prompt on the left, answering on the right), five zoom levels (Ctrl and + / −, Ctrl+0 to reset), hold **Tab** to peek at the hint without leaving the field, **Shift+Enter** to skip, and rotating tips in the footer
- **Phone**: Large tap targets, a one-row header, and the keyboard opens only when you tap the answer field, then stays open between questions. On Android it turns with your phone: held sideways, the prompt sits on the left and the answer on the right, above the keyboard too

---

## Technologies

| Layer | What it uses |
| --- | --- |
| **App shell** | [Tauri 2](https://tauri.app/) with a thin Rust backend (window state, install detection, updater, the local assistant connection and Discord status) and small Kotlin plugins on Android (APK installer, system bars) |
| **Frontend** | React 19 + TypeScript + Vite + Tailwind CSS |
| **Storage** | A local SQLite database (`tauri-plugin-sql`) for texts, cards and the optional practice history, with versioned migrations; the browser build keeps them in memory only |
| **Logic** | Pure, seedable TypeScript modules for answer checking, the adaptive model and multiple-choice options, shared by every platform and covered by `bun test` |
| **Tooling** | Bun, Biome, GitHub Actions (checks, signed release builds, monthly dictionary updates) |

---

## Installation

### Windows and Linux

Go to the [Releases](https://github.com/Rodrigo-Matuz/kanatype/releases/) page for Windows (`*-setup.exe`) and x86_64 Linux (`.deb`, `.rpm`, AppImage) downloads. For other platforms, build from source.

The Windows installer and the AppImage update themselves from inside the app. `.deb`/`.rpm` and Nix installs show a notice when a new version is out.

> [!NOTE]
> **"Windows protected your PC".** Windows SmartScreen shows this for new apps that aren't signed with a paid certificate. Click **More info** → **Run anyway**. Updates installed from inside the app don't show it again.

> [!TIP]
> **Updates**: when a new version is out, the app shows a notice with **Check it out**, then **Update**. You can also look for one yourself in **Settings** → **Check now**.

### Android

Download `KanaType_<version>_arm64.apk` from the [latest release](https://github.com/Rodrigo-Matuz/kanatype/releases/latest) on your phone and open it (Android 7.0 or newer, 64-bit ARM, which is almost every phone from recent years). Android asks once to allow your browser to install apps.

> [!NOTE]
> **"App scan recommended" from Google Play Protect.** Android shows this for apps that don't come from Google Play and that Google hasn't seen yet, which includes every new KanaType version for a while after release. It doesn't mean something was found. Tap **Scan app** and Google checks it, or **Install without scanning**.

> [!WARNING]
> **"Harmful app blocked" from Google Play Protect.** Some new KanaType builds get this label from Google's automatic checks, which can be wrong for a small app outside Google Play. KanaType asks for only two permissions (internet, and installing its own updates) and the source is public. If you'd rather not tap **Install anyway**, you can [build the app yourself](#build-from-source) (an Android build also needs the [Tauri Android prerequisites](https://tauri.app/start/prerequisites/#android)), or upload the APK to [VirusTotal](https://www.virustotal.com/) and check the result first. A build you make yourself is signed with your own key, so it can't take updates from the official releases (and the in-app update won't work for it): to update, build it again.

> [!TIP]
> **Updates** happen inside the app: when the notice appears, choose **Check it out**, then **Update** (or look for one in **Settings** → **Check now**). The first time, Android asks you to allow KanaType to install apps; your progress is kept.

### NixOS / Home Manager (x86_64 Linux)

<details>
<summary>Show Nix instructions</summary>

<br>

Add the input to your existing `flake.nix`:

```nix
inputs.kanatype.url = "github:Rodrigo-Matuz/kanatype";
```

Then import and enable its module in your Home Manager configuration:

```nix
{ inputs, ... }: {
  imports = [ inputs.kanatype.homeManagerModules.default ];
  programs.kanatype.enable = true;
}
```

For a standalone Home Manager flake, pass `inputs` with
`home-manager.lib.homeManagerConfiguration { extraSpecialArgs = { inherit inputs; }; ... }`.
For NixOS with Home Manager as a module, set
`home-manager.extraSpecialArgs = { inherit inputs; };` instead.
Then apply your usual Home Manager or NixOS configuration. The package installs
`kanatype` and a desktop launcher. Alternatively, install just the package with
`nix profile install github:Rodrigo-Matuz/kanatype` (do not install it both ways).

The flake packages the latest published Linux `.deb` for x86_64. It fetches a
pinned release artifact with a verified hash, not a build of your local working
tree, and is re-pinned automatically after each release. To get a newer version,
run `nix flake update kanatype` and rebuild (the app shows this command when an
update is out).

</details>

### Build from Source

<details>
<summary>Build instructions</summary>

<br>

Requires [Bun](https://bun.sh/), a [Rust toolchain](https://rustup.rs/) and the [Tauri prerequisites](https://tauri.app/start/prerequisites/) for your system.

```bash
git clone https://github.com/Rodrigo-Matuz/kanatype.git
cd kanatype
bun install
bun run tauri build
```

The built executable and installers are in `src-tauri/target/release/`.

</details>

---

## Run Locally (Browser Mode)

<details>
<summary>Start the browser preview</summary>

<br>

You can run the app in your browser for development, without building the desktop app:

```bash
bun run dev
```

Then open http://localhost:1420. Changes to the interface reload instantly.

Run the same checks as CI with:

```bash
bun run check
bun run check:rust
```

`check` runs Biome, the type checks (app and scripts), the translation check, the tests and the build.
`check:rust` runs Clippy and the Rust tests; run it after `check`, because the Rust build needs `dist/`.

</details>

---

## Permissions & Security

KanaType follows **Tauri 2**'s capability-based permission model and only requests what it needs: window controls and zoom, opening links in your browser, its own database and exporting it, and installing its own updates. You can inspect the permissions in [`src-tauri/capabilities/default.json`](src-tauri/capabilities/default.json) (desktop) and [`src-tauri/capabilities/mobile.json`](src-tauri/capabilities/mobile.json) (Android). The app also runs under a strict content security policy: it loads and runs nothing from outside itself. To report a vulnerability privately, see [SECURITY.md](SECURITY.md).

Updates are signed, and the app checks the signature (and, on Android, the file's size and SHA-256 hash) before installing. The only network request KanaType makes is the update check to GitHub, which sends no learning data and can be switched off in Settings. Discord status and the AI assistant connection talk only to programs on your own computer, and both are described in the [privacy inventory](docs/PRIVACY_INVENTORY.md). Practice, the dictionary, your texts and cards, and your progress all work offline.

---

## Customizing Datasets

You can easily modify the character datasets (Hiragana, Katakana, and Kanji) to suit your learning needs.

For detailed information about the current datasets and how to customize them, see:

→ **[src/data/README.md](src/data/README.md)**

This document includes explanations about small characters, yōon combinations, design decisions, and instructions for adding or removing characters.

### JLPT-aligned kanji curriculum

An offline, generated **unofficial** kanji study corpus is available at `src/data/jlpt/curriculum.json`. Its 2,211 entries are grouped as:

| Level | N5 | N4 | N3 | N2 | N1 |
| --- | :---: | :---: | :---: | :---: | :---: |
| **Kanji** | 79 | 166 | 367 | 367 | 1,232 |

Regenerate it from the pinned bundled sources with `bun scripts/generate-jlpt.ts`. See [data sources, checksums, transformations and attribution](docs/DATA_SOURCES.md) and the [implementation plan](docs/JLPT_PLAN.md).

English mode covers all 2,211 entries. Portuguese mode offers meaning questions for the 1,929 entries with Portuguese KANJIDIC2 glosses (all N5–N2 entries and 950 N1 entries); the other 282 remain browsable in the reference with an untranslated label, not English-only practice questions. Kana questions are the same in both languages. Dictionary-meaning answers and searches ignore accents (so `ideia` matches `idéia`), while the romaji of a kana stays strict (a kanji's reading is also accepted in the usual spellings, such as `shi` or `si`, `kyou` or `kyō`). These sets do **not** teach every character's reading in context.

> [!IMPORTANT]
> Since its 2010 revision the JLPT [no longer publishes lists of the kanji, vocabulary and grammar it tests](https://www.jlpt.jp/e/faq/index.html) (see "Why is Test Content Specifications no longer available"). These levels are approximate study groupings, not exam requirements or a measure of readiness.

The dictionary data is kept current: a monthly GitHub Actions job runs `bun run update:kanjidic`, which downloads the latest KANJIDIC2, validates it, regenerates the app data and opens a pull request for review.

### Help translate

You don't need to be a programmer to help. Most translation work is editing text between quotes. If anything below is confusing, [open an issue](https://github.com/Rodrigo-Matuz/kanatype/issues) with your translations pasted in it, and I'll put them in place for you. The same guide sits next to the files, in [`src/i18n/locales/README.md`](src/i18n/locales/README.md).

<details>
<summary><strong>Fix or improve an existing translation</strong></summary>

<br>

All the text you see in the app lives in two files:

- [`src/i18n/locales/en.json`](src/i18n/locales/en.json) — English
- [`src/i18n/locales/pt-BR.json`](src/i18n/locales/pt-BR.json) — Português (Brasil)

Each line is a **key** (left, never change it) and the **text** (right, translate this):

```json
"practice.title": "Learn one character at a time.",
```

becomes, in `pt-BR.json`:

```json
"practice.title": "Aprenda um caractere de cada vez.",
```

Words in curly braces are filled in by the app, so keep them exactly as they are, just move them where they fit in your sentence:

```json
"practice.coverage.exact": "N{level} only",      // English
"practice.coverage.exact": "Somente N{level}",   // Portuguese: {level} kept
```

(The `// …` notes above are only explanations; don't add them to the file.)

</details>

<details>
<summary><strong>Add a new language (example: Spanish)</strong></summary>

<br>

Adding a language means adding files, no code. The app finds them on its own. Use your language's code in the file names, e.g. `es` for Spanish, `fr` for French, `de` for German, or `es-MX` for a regional variant. The example uses `es`.

**1. Copy the English file and translate it.**
Copy `src/i18n/locales/en.json` to **`src/i18n/locales/es.json`**, then translate every text on the right side (see "Fix or improve" above). Keep every key, even if a text stays the same. Translate your language's own name too; it is what the language picker shows:

```json
"app.language.name": "Español",
```

**2. Kanji meanings (optional, but needed for kanji practice in your language).**
The interface text and the kanji *meanings* are separate. Portuguese meanings live in [`src/data/jlpt/pt-meanings.json`](src/data/jlpt/pt-meanings.json). For your language, create a file named after it, e.g. **`src/data/jlpt/es-meanings.json`**, in the same shape: each kanji, then its meanings, most common first.

```json
{
	"日": ["día", "sol", "Japón"],
	"人": ["persona"],
	"大": ["grande"]
}
```

- You don't have to cover every kanji. Kanji without a meaning in your language are simply not asked in your language.
- Only use meanings you're sure of, or from a source whose licence allows it, and mention the source in your pull request. KANJIDIC2, which the Portuguese meanings come from, also has Spanish and French meanings; just ask and I can generate those for you.
- A meanings file named with just the base language (`es-meanings.json`) is also used by regional variants (`es-MX`).

Until a meanings file exists, kana practice and the whole interface still work in your language.

**3. Check your work (if you can run commands).**

```sh
bun install
bun run check:translations   # registers your language and checks every key and {placeholder}
bun test
bun run dev                   # open the app and pick your language
```

`bun run dev` also picks up new language files while it is running. If you can't run these commands, just open the pull request; the automatic checks will run them and I'll help with anything that fails.

<sub>For developers: `scripts/locales.ts` scans `src/i18n/locales/*.json` and `src/data/jlpt/*-meanings.json` and writes `src/i18n/locales.generated.ts` (commit it). `bun run dev`, `bun run build` and `bun run check:translations` refresh it, and a test fails if it is out of date.</sub>

</details>

Romaji answers (like `ka` or `shi`) are not translated: they are the same in every language.

---

## Roadmap

- [x] **In-app updates**: desktop (Windows NSIS, Linux AppImage) and Android APK, with update notices for `.deb`, `.rpm` and Nix installs. See the [plan](docs/IN_APP_UPDATER_PLAN.md).
- [x] **Android** (1.5.0): an APK on GitHub Releases for 64-bit ARM phones (`arm64-v8a`), with in-app updates.
- [x] **Settings page** (1.6.0): language, theme, version and updates, window buttons.
- [x] **2.0**: your own texts and cards, Results, optional practice history, Discord status and AI assistant connection.
- [x] **2.3**: motion with three levels, automatic backup to a folder you choose, restore from a backup, and an aggressive adaptive practice setting.
- [x] **2.4**: your own colours and corners, Track speed, adjustable text size, card search and a new font.
- [ ] **Drawing practice**: planned for a later 2.x release.
- [ ] **In-app dataset editor**: modify characters, add custom entries, etc.
- [ ] **More platforms on request**: other Android builds (older 32-bit phones, x86 devices), Google Play and iOS are planned only if there is demand. If you would use one of them, or can help build or test it, please [open an issue](https://github.com/Rodrigo-Matuz/kanatype/issues) so I know there is interest.

---

## Contributing

Contributions are welcome! Feel free to [open issues](https://github.com/Rodrigo-Matuz/kanatype/issues) or submit pull requests for:

- New features
- Contextual, editorially reviewed kanji reading and vocabulary prompts
- Bug fixes
- UI/UX improvements
- Translations (see [Help translate](#help-translate))

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, checks and conventions, and [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) for how the code fits together.

---

## Credits

KanaType stands on data that other people generously shared:

| Data | Source |
| --- | --- |
| **Kanji readings and meanings** | [KANJIDIC2](https://www.edrdg.org/wiki/index.php/KANJIDIC_Project) by **Jim Breen** and the [Electronic Dictionary Research and Development Group (EDRDG)](https://www.edrdg.org/), used under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) ([licence](https://www.edrdg.org/edrdg/licence.html)) |
| **Portuguese kanji meanings** | Contributed to KANJIDIC by **Markus Pristovsek** and **Wladimir Carvalho**. They are why KanaType can teach kanji in Portuguese |
| **JLPT level lists** | [Tanos JLPT resources](http://www.tanos.co.uk/jlpt/), compiled into a level table by [KanjiAPI](https://github.com/onlyskin/kanjiapi.dev) |
| **Look-alike kanji** | [similar-kanji](https://github.com/siikamiika/similar-kanji) by **siikamiika** (MIT), used for the multiple-choice options |
| **App font** | [Noto Sans JP](https://fonts.google.com/noto/specimen/Noto+Sans+JP) (Latin letters), [SIL Open Font License](public/licences/NotoSansJP-OFL.txt) |

Thank you all. Full source, checksum and licence details are in [Data Sources](docs/DATA_SOURCES.md); no upstream party endorses KanaType.

---

## Support the Project

If you find **KanaType** useful and want to support its development, consider sponsoring me on Ko-fi. Any amount is greatly appreciated!

<p align="center">
  <a href="https://ko-fi.com/matuz">
    <img src="https://img.shields.io/badge/Support%20me%20on-Ko--fi-FF5E5B?style=for-the-badge&logo=ko-fi&logoColor=white" alt="Support me on Ko-fi">
  </a>
</p>

---

## About

A simple and effective tool to help you learn Japanese characters, one at a time.

<div align="center">

Made with ❤️ by [Rodrigo Matuz](https://matuz.me)

</div>

---

## License

[MIT](LICENSE) for application code. Bundled KANJIDIC2-derived curriculum metadata is adapted under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with separate upstream attribution and Tanos/KanjiAPI level-list credits in [Data Sources](docs/DATA_SOURCES.md). The MIT code licence does not cover that adapted metadata.