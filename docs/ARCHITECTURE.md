# Architecture

KanaType is one React + TypeScript frontend that runs in three hosts. A thin Rust layer (Tauri 2) adds
storage, updates and two desktop integrations, and a pair of small Kotlin plugins do the Android-only work.

```
            ┌───────────────────────────── React frontend (src/) ─────────────────────────────┐
            │ pages/ ── components/ ── hooks/ ──► lib/ (pure logic + platform glue)            │
            │                                    lib/storage (SqlDriver, libraries, recorder)  │
            └───────────────┬───────────────────────────┬──────────────────────┬─────────────┘
                            │ Tauri IPC                  │ events                │ in-memory
          ┌─────────────────▼────────────┐   ┌──────────▼──────────┐   ┌────────▼─────────┐
          │ Rust (src-tauri/src)          │   │ MCP bridge (desktop)│   │ Browser preview   │
          │ plugins: sql, fs, dialog,     │   │ local socket ◄──────┼── kanatype --mcp   │
          │ opener, updater*, process*,   │   │ (named pipe / Unix  │   (helper, stdio)   │
          │ window-state*; commands       │   │ file socket)        │                     │
          └──────────────┬────────────────┘   └─────────────────────┘   └──────────────────┘
                         │ Android only
               ┌─────────▼──────────┐
               │ Kotlin plugins      │  InstallerPlugin (APK update), SystemBarsPlugin
               └────────────────────┘                       * = desktop only
```

## Hosts

| | Desktop (Windows, Linux) | Android (arm64) | Browser (`bun run dev`) |
| --- | --- | --- | --- |
| Practice data (cards, texts, history) | SQLite via `tauri-plugin-sql`, file `kanatype.db` in the app config folder | same | in memory, lost on reload. No history |
| Adaptive progress | `localStorage` key `kanatype-progress-v1` (`src/lib/adaptive/storage.ts`) | same | same |
| Updates | `tauri-plugin-updater` + `latest.json` (Windows NSIS, AppImage). `.deb`/`.rpm`/Nix get a notice (`src-tauri/src/install_kind.rs`) | `InstallerPlugin` + Rust Minisign check + `mobile.json` (`src/lib/update/android.ts`, `src-tauri/src/mobile_update.rs`) | none |
| Discord status | yes (`src-tauri/src/discord.rs`) | no | no |
| AI assistants (MCP) | yes (`src-tauri/src/mcp/`) | no | no |

What each host can do is decided in one place: `capabilities()` in `src/lib/platform/platform.ts`.

## Frontend layers

- **`src/pages/`**: one component per route (`src/app/App.tsx`): Practice `/`, Results, Table (reference),
  Text, Cards, Settings, Privacy & data, Plus, NotFound.
- **`src/components/`**: UI grouped by feature (`cards/`, `text/`, `results/`, `mcp/`, `update/`,
  `settings/`, `contact/`, `plus/`, `ui/`).
- **`src/hooks/`**: React glue around the logic: `usePracticeSession`, `useProgress`,
  `useLearningRecorder`, `useCardServices` and `useTextServices` (both thin wrappers over `useStoreServices`), `useDiscordPresence`, `useCloseFlush`, ….
- **`src/lib/`**: logic. Pure, seedable modules (`adaptive/`, `cards/`, `textTyping/`, `jlpt/`,
  `results/`, `choices.ts`, `practice.ts`, `tips.ts`) take `random` and `now` as parameters. Platform glue
  (`platform.ts`, `windowDrag.ts`, `openExternal.ts`, `update/native.ts`, `update/android.ts`,
  `storage/tauriSql.ts`, …) lives next to them.
- **`src/i18n/`**: `en.json`, `pt-BR.json` and the generated `locales.generated.ts`.
- **`src/data/`**: kana tables, the JLPT curriculum (`jlpt/curriculum.json`), Portuguese meanings, and
  look-alike kanji. Generated from `data/sources/` by `scripts/generate-jlpt.ts`.

## Storage

```
pages/components ─► hooks (useCardServices, useTextServices, useLearningRecorder)
                      │
                      ▼
            openLearningStore()  (src/lib/storage/database.ts: open once, migrate, status)
                      │
                      ▼
            LearningStore = texts + cards + challenges + cardReviews + record()/export/…  (learningStore.ts)
                      │
                      ▼
            SqlDriver (sql.ts: one queue, BEGIN IMMEDIATE … COMMIT)  ◄── testDriver.ts (bun:sqlite) in tests
                      │
                      ▼
            tauriSql.ts ─► open_learning_db (one connection) + @tauri-apps/plugin-sql ─► sqlx SQLite
```

- The UI never writes SQL. Everything goes through the `SqlDriver` interface.
- Migrations: see [DATABASE.md](DATABASE.md).
- Writes from practice are batched by the recorder (`src/lib/storage/recorder.ts`): every 3 s, every 20
  answers, or when the page is hidden. After three failed writes in a row, recording stops and Settings
  says so. Practice itself never waits for the database.
- The learning database is opened by the Rust command `open_learning_db` (`src-tauri/src/learning_db.rs`),
  which builds the SQLite pool on a **single connection** and registers it with `tauri-plugin-sql`. The webview
  then uses the plugin's `execute` and `select`, never its `load`. This is what makes the multi-call
  `BEGIN IMMEDIATE … COMMIT` transactions correct.

## AI assistants (MCP), desktop only

1. The assistant starts `kanatype --mcp` (`src-tauri/src/main.rs`), which speaks MCP over stdio
   (`src-tauri/src/mcp/mod.rs`).
2. The helper reads the token file and connects to the running app over a local socket: a named pipe
   `kanatype-mcp-<user>` on Windows, a filesystem socket (`$XDG_RUNTIME_DIR/kanatype/mcp.sock`) on Linux. Before
   sending anything it checks the server runs as the same user (`src-tauri/src/mcp/endpoint.rs`, `paths.rs`,
   `client.rs`).
3. The app's listener (`src-tauri/src/mcp/bridge.rs`) checks the token (`wire.rs`) and the method
   allow-list (`WEBVIEW_METHODS` in `bridge.rs`), then forwards the request to the webview as an
   `mcp-request` event.
4. `src/components/mcp/McpBridge.tsx` passes it to `createRequestHandler` (`src/lib/mcp/session.ts`), which
   runs the tool (`src/lib/mcp/tools.ts` for cards, `textTools.ts` for texts) and asks the user to confirm
   changes (`McpConfirmDialog`, skipped when "Always allow" is on). The answer goes back through `mcp_reply`.

Threats and mitigations: [MCP_THREAT_MODEL.md](MCP_THREAT_MODEL.md).

## Updates

- **Desktop:** `src/lib/update/updater.ts` (a state machine with injected adapters) and `update/native.ts`
  (the Tauri updater). Rust `install_kind` tells the UI whether this install can update itself.
- **Android:** `src/lib/update/android.ts` fetches `mobile.json` through `InstallerPlugin.fetch`, downloads
  the APK into the app's private cache, checks its size and SHA-256, verifies the Minisign signature in
  Rust (`verify_update`), then opens Android's install prompt.
- Feeds and signatures are produced by `.github/workflows/release.yml`. The release process document is still to come.

## Discord status, desktop only

`src/lib/discord/payload.ts` builds an allow-listed payload (never a character, answer, text or score).
`src-tauri/src/discord.rs` sanitises it again and talks to the local Discord client on a worker thread.

## Further reading

- How the adaptive practice works: [ADAPTIVE_PRACTICE_PLAN.md](ADAPTIVE_PRACTICE_PLAN.md)
- Kanji data, checksums and the monthly update: [DATA_SOURCES.md](DATA_SOURCES.md)
- Text and challenge interfaces: [SERVICES.md](SERVICES.md)
- What is stored and sent: [PRIVACY_INVENTORY.md](PRIVACY_INVENTORY.md)
