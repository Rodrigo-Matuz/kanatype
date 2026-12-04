# KanataType

A clean, focused desktop app for learning and practicing Japanese kana (Hiragana & Katakana) and Kanji.

Built with **Tauri** for a lightweight, native-feeling experience.

---

## Preview

![KanataType practice screen](assets/preview.png)

---

## Features

- **Multiple Script Modes**: Practice Hiragana, Katakana, Kanji — individually or combined
- **Smart Filtering**: Toggle any combination of scripts (always at least one active)
- **Interactive Learning**: Type the romaji reading of a kana, or an English or Portuguese dictionary meaning of a JLPT-aligned kanji, according to the selected app language. Hints, skips, counts, and streaks work for both
- **Level Selection**: Practice N5 through N1 kanji by introduction level or cumulatively (for example, Through N3 includes N5 + N4 + N3); kana toggles remain independent
- **Reference Table**: Search the full kana and kanji library by character, reading, meaning, or N-level; progressively show more results
- **Dark/Light Theme**: Built-in theme switcher that follows the system by default
- **Responsive UI**: Keyboard-accessible React + TypeScript interface
- **English / Brazilian Portuguese**: Switch languages on either screen; the choice persists, and Portuguese meaning prompts accept Portuguese answers instead of English ones

---

## Technologies

This application is built with **Tauri 2** — a secure and lightweight framework for desktop applications.

- **Backend**: Rust  
  High performance, memory safety, and native system integration
- **Frontend**: React + TypeScript + Vite  
  Modern, type-safe, and fast development experience

---

## Installation

### From Releases (Recommended)

Go to the [Releases](https://github.com/Rodrigo-Matuz/kanatype/releases/) page for Windows and x86_64 Linux downloads. For other platforms, build from source.

### NixOS / Home Manager (x86_64 Linux)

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

The flake packages the published **1.3.0** Linux `.deb` for x86_64, including
the offline JLPT-aligned study curriculum and Brazilian Portuguese. It fetches a pinned release
artifact, not a build of your local working tree. To receive a newer release,
update the flake input after its version and verified asset hash are updated.

### Build from Source

<details>
<summary>Build instructions</summary>

1. **Clone the repository**
   ```bash
   git clone https://github.com/Rodrigo-Matuz/kanatype.git
   cd kanatype
   ```

2. **Install frontend dependencies**

   ```bash
   bun install
   # or
   npm install
   ```

3. **Build the desktop app**

   ```bash
   bun run tauri build
   # or
   npm run tauri build
   ```

The built executable will be available in:

```
src-tauri/target/release/
```

</details>

---

## Run Locally (Browser Mode)

<details>
<summary>Start the browser preview</summary>

If you don’t want to build the desktop app, you can run it directly in your browser for development:

```bash
bun run dev
# or
npm run dev
```

Then open:

```
http://localhost:1420 (most likely)
```

This mode is ideal for faster development and testing UI changes.

Run the frontend checks with `bun test` and `bun run build`.
</details>

---

## Permissions & Security

KanataType follows **Tauri 2**'s strict capability-based permission model and only requests the minimum permissions needed.

You can inspect all permissions in:
```json
src-tauri/capabilities/default.json
```

---

## Customizing Datasets

You can easily modify the character datasets (Hiragana, Katakana, and Kanji) to suit your learning needs.

For detailed information about the current datasets and how to customize them, see:

→ **[src/data/README.md](src/data/README.md)**

This document includes explanations about small characters, yōon combinations, design decisions, and instructions for adding or removing characters.

### JLPT-aligned kanji curriculum (on `main`)

An offline, generated **unofficial** kanji study corpus is available at `src/data/jlpt/curriculum.json`. Its 2,211 entries are grouped as N5 (79), N4 (166), N3 (367), N2 (367), and N1 (1,232). Regenerate it from the pinned bundled sources with `bun scripts/generate-jlpt.ts`. See [data sources, checksums, transformations and attribution](docs/DATA_SOURCES.md) and the [implementation plan](docs/JLPT_PLAN.md).

Select Kanji, then choose a level and **Through N…** or **N… only**. English mode covers all 2,211 entries. Portuguese mode offers meaning questions for the 1,929 entries with Portuguese KANJIDIC2 glosses (all N5–N2 entries and 950 N1 entries); the other 282 remain browsable in the reference with an untranslated label, not English-only practice questions. Kana questions are the same in both languages. Dictionary-meaning answers and searches ignore accents (so `ideia` matches `idéia`), while romaji spelling remains strict. These sets do **not** teach every character's reading in context. The [JLPT does not publish an official post-2010 kanji list](https://www.jlpt.jp/e/faq/index.html#anchor28); these levels are approximate study groupings, not exam requirements or a measure of readiness. The 1.3.0 installers and the release-pinned opt-in Nix flake include Portuguese.

### Help translate

You don't need to be a programmer to help. Most translation work is editing text between quotes. If anything below is confusing, [open an issue](https://github.com/Rodrigo-Matuz/kanatype/issues) with your translations pasted in it, and I'll put them in place for you.

<details>
<summary><strong>Fix or improve an existing translation</strong></summary>

All the text you see in the app lives in two files:

- [`src/i18n/en.json`](src/i18n/en.json) — English
- [`src/i18n/pt-BR.json`](src/i18n/pt-BR.json) — Português (Brasil)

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

Use your language's code everywhere below, e.g. `es` for Spanish, `fr` for French, `de` for German, or `es-MX` for a regional variant. The example uses `es`.

**1. Copy the English file and translate it.**
Copy `src/i18n/en.json` to `src/i18n/es.json`, then translate every text on the right side (see "Fix or improve" above). Keep every key, even if a text stays the same.

**2. Add your language's name to every language file.**
Each file has a list of language names. Add yours **in all of them** (`en.json`, `pt-BR.json` and your new `es.json`), next to the others:

```json
"app.language.en": "English",
"app.language.pt-BR": "Português (Brasil)",
"app.language.es": "Español",
```

**3. Tell the app the language exists**, in [`src/i18n/translation.ts`](src/i18n/translation.ts). There are four small spots, shown here already changed:

```ts
import en from "./en.json";
import es from "./es.json";                          // ← add this line
import ptBR from "./pt-BR.json";

export type Language = "en" | "pt-BR" | "es";       // ← add | "es"

const catalogs = {
	en,
	"pt-BR": ptBR,
	es,                                               // ← add this line
};

export function resolveLanguage(value: unknown): Language {
	return value === "pt-BR" || value === "es" ? value : "en";   // ← accept "es"
}
```

**4. Show it in the language picker**, in [`src/components/Header.tsx`](src/components/Header.tsx):

```ts
const languages: Language[] = ["en", "pt-BR", "es"];
```

**5. Let the checker know**, in [`scripts/check-translations.ts`](scripts/check-translations.ts):

```ts
import es from "../src/i18n/es.json";
validateCatalog(en, es);
```

**6. Kanji meanings (optional, but needed for kanji practice in your language).**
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
- Connecting the file to the app (in [`src/data/jlpt/meanings.ts`](src/data/jlpt/meanings.ts)) is a small code change; I'm happy to do it if you send the file.

Until a meanings file exists, kana practice and the whole interface still work in your language.

**7. Check your work (if you can run commands).**

```sh
bun install
bun run check:translations   # every key is present and {placeholders} match
bun test
bun run dev                   # open the app and switch to your language
```

If you can't run these, just open the pull request; the automatic checks will run them and I'll help with anything that fails.

</details>

Romaji answers (like `ka` or `shi`) are not translated: they are the same in every language.

---

## TODO

- [ ] **In-app updates**: desktop (Windows NSIS, Linux AppImage) and Android APK, with update notices for `.deb` and Nix installs. See the [plan](docs/IN_APP_UPDATER_PLAN.md).
- [ ] **Android**: an APK on GitHub Releases is planned first.
- [ ] **Google Play and iOS**: planned only if there is demand. If you would use either, or can help build or test it, please [open an issue](https://github.com/Rodrigo-Matuz/kanatype/issues) so I know there is interest.
- [ ] **Settings Page**
  - Themes and user preferences
  - In-app dataset editor (modify characters, add custom entries, etc.)

---

## Contributing

Contributions are welcome! Feel free to open issues or submit pull requests for:

- New features
- Contextual, editorially reviewed kanji reading and vocabulary prompts
- Bug fixes
- UI/UX improvements
- Translations

---

## Support the Project

If you find **KanataType** useful and want to support its development, consider [sponsoring me on Ko-fi](https://ko-fi.com/matuz).

Any amount is greatly appreciated!

---

## About

A simple and effective tool to help you learn Japanese characters.

Made with ❤️ by [Rodrigo Matuz](https://matuz.me)

---

**License**: [MIT](LICENSE) for application code. Bundled KANJIDIC2-derived curriculum metadata is adapted under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/), with separate upstream attribution and Tanos/KanjiAPI level-list credits in [Data Sources](docs/DATA_SOURCES.md). The MIT code licence does not cover that adapted metadata.
