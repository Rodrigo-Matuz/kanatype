# Contributing to KanaType

Thanks for helping. This guide covers setup, the checks every change must pass, and the project's
conventions. If you only want to fix or add a translation, the
[Help translate](README.md#help-translate) section of the README is all you need.

Pull requests are welcome (see [Contributing](README.md#contributing) in the README for what kinds). For a
larger change, opening an issue first saves everyone time.

## Prerequisites

| Tool | Version | Used for |
| --- | --- | --- |
| [Bun](https://bun.sh/) | 1.4.2 (the version CI uses) | installing, tests, scripts, the frontend build |
| [Rust](https://rustup.rs/) | the version in `src-tauri/rust-toolchain.toml` (rustup installs it for you) | the Tauri app (`src-tauri/`) |
| [Tauri prerequisites](https://tauri.app/start/prerequisites/) | for your OS | desktop builds |
| JDK | 21 (Temurin in CI) | Android builds only |
| Android SDK + NDK | NDK `29.0.14206865` | Android builds only |

Use **Bun, never npm or yarn**. `bun.lock` is the only lockfile.

On Linux, the desktop build needs (Ubuntu 22.04 package names, from `.github/workflows/ci.yml`):

```sh
sudo apt-get install -y libwebkit2gtk-4.1-dev build-essential curl wget file \
  libxdo-dev libssl-dev librsvg2-dev libayatana-appindicator3-dev patchelf
```

## Setup

```sh
git clone https://github.com/Rodrigo-Matuz/kanatype.git
cd kanatype
bun install --frozen-lockfile
```

## Running the app

| Target | Command | Notes |
| --- | --- | --- |
| Browser (fastest loop) | `bun run dev` → http://localhost:1420 | Cards and texts live **in memory** only and are lost when the page closes. There is no practice history, Discord status, AI assistant connection or updater (`capabilities()` in `src/lib/platform/platform.ts`) |
| Desktop | `bun tauri dev` | Uses the real SQLite database in the app's config folder |
| Desktop release build | `bun tauri build` | Installers end up in `src-tauri/target/release/bundle/` |
| Android (unsigned, arm64) | `NDK_HOME=$ANDROID_HOME/ndk/29.0.14206865 bun tauri android build --apk --target aarch64` | Only `arm64-v8a` is built and shipped. For a signed build, set `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD` and `ANDROID_KEY_ALIAS` (see `src-tauri/gen/android/app/build.gradle.kts`) |

> **Note on `bun tauri android dev`:** it sets `TAURI_DEV_HOST`, and `vite.config.ts` then makes the dev
> server listen on your network, not just on localhost. Only use it on a network you trust.

## Checks (run both before you push)

```sh
bun run check
bun run check:rust
```

`check` runs Biome (`biome check .`, lint and format, never writing), the type checks for the app and for
`scripts/`, the translation check (every key and `{placeholder}` in every language), the tests (`bun:test` with
happy-dom) and the build. `check:rust` runs `cargo clippy --locked --all-targets -- -D warnings` and
`cargo test --locked` in `src-tauri/`; run it after `check`, because the Rust build embeds `dist/`. CI runs the
same steps one by one (`.github/workflows/ci.yml`), so a failure there names the step.

If Biome reports line endings or formatting on files you did not touch, your Git checkout probably turned LF
into CRLF (`core.autocrlf`); `biome.json` expects LF. Linux CI is the reference.

`bun run build` (and `bun run dev`) run `scripts/locales.ts`, which **rewrites
`src/i18n/locales.generated.ts`** if a language file was added or removed. That file is committed. If it
changes, commit it with your change. A test fails when it's out of date.

To format your files, run `bunx @biomejs/biome check --write <paths>` locally. CI never writes.

## Conventions

- **Formatting:** Biome, tabs, line width 100 (`biome.json`). Imports use the `@/` alias for `src/`.
- **Logic modules stay pure and seedable.** New logic goes in `src/lib/` as plain functions. Randomness and
  time are passed in (for example `random: () => number = Math.random`, `now = Date.now`). Look at
  `src/lib/adaptive/model.ts`, `src/lib/practice/choices.ts` and `src/lib/practice/tips.ts`. Pure modules don't import
  `@tauri-apps/*` or React, and don't touch `document`, `window` or `localStorage`; Biome enforces the
  imports for `src/lib/cards`, `textTyping`, `jlpt`, `results`, `adaptive` and a few single files
  (`overrides` in `biome.json`).
- **Where a file goes.** In the folder for what it is (`src/pages/<Page>/`, `src/components/<group>/`,
  `src/hooks/<group>/`, `src/lib/<group>/`), with its test beside it. Don't leave new files loose at the root of
  those folders. See [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).
- **Comments.** Every function, type and exported constant gets a `/** */` (Rust: `///`, and `//!` for a module)
  that says what the code cannot show: units, what it returns for missing input, side effects, which platform.
  The folders with rules that are easy to break (`src/lib/storage`, `src/lib/mcp`, `src-tauri/src`,
  `src/i18n/locales`) have a README; read it before changing them.
- **Animation** goes through `src/components/motion` (read its README). Every animation has a tier, `main` or
  `extra`, and plays only where `allows(level, tier)` says so: the learner picks No, Reduced or Full motion in
  Settings, and Reduced keeps only the main things. Don't add `transition`, `animation` or a Motion component
  that ignores the level; CSS transitions are already switched off at No and Reduced motion.
- **Platform checks** go through `capabilities()` in `src/lib/platform/platform.ts`, never ad-hoc user-agent tests.
- **Preferences** go through the typed registry in `src/lib/core/preferences.ts`. A new `localStorage` key needs an
  entry in `docs/PRIVACY_INVENTORY.md`. `src/lib/core/privacyInventory.test.ts` fails without one.
- **UI never touches SQL.** Components and pages use the services (`useCardServices`, `useTextServices`,
  `openLearningStore`), which are written against the `SqlDriver` interface in `src/lib/storage/sql.ts`.
- **Storage parity.** `CardLibrary` and `TextLibrary` each have an SQLite implementation (`src/lib/storage/`)
  and an in-memory one (`src/lib/cards/library.ts`, `src/lib/textTyping/library.ts`), and both run the same
  test suite. Change both together.
- **Database schema changes** are append-only migrations. See [docs/DATABASE.md](docs/DATABASE.md). Never
  edit a shipped migration step.
- **SQL is always parameterised** (`?` placeholders). Never build SQL from user data.
- **Text and translations:** every user-visible string is a key in `src/i18n/locales/en.json` and
  `src/i18n/locales/pt-BR.json`, and each file stays sorted by key. `bun run locales:sort` sorts them in
  place; `bun run check:translations` fails on a missing key, a changed `{placeholder}` or an out-of-order key.

## Commits and pull requests

- Keep one logical change per commit. Commit titles in this repository are short plain sentences that say
  what changed for the user, for example `Settings: a short line under each title, the rest behind an (i)`.
- `RELEASE.md` becomes the next release's notes (`scripts/release.ts notes`): a change users will notice
  goes there under `## New`, `## Changed` or `## Fixes`.
- Pull requests run `.github/workflows/ci.yml`. It must be green.

## Releases

Releases are made by the maintainer; a version tag signs and publishes a real release, so please don't push
tags (the `v*` tags are protected on GitHub: only the maintainer can create them).
