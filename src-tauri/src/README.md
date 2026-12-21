# Native side (Rust)

The Tauri app: it builds the window, registers the commands the TypeScript frontend can `invoke`, and owns what a
webview should not: the database connection, the local socket for AI assistants, the Discord status and the
Android installer checks. The frontend is in [`src/`](../../src); how the two fit together is in
[`docs/ARCHITECTURE.md`](../../docs/ARCHITECTURE.md).

## Layout

| Path | What it is | Platform |
|---|---|---|
| `main.rs` | Desktop entry point. Starts the app, or the `--mcp` helper for an AI assistant. | desktop |
| `lib.rs` | The module list, `run()` (plugins, state, command registration) and the exit hook. | all |
| `database/` | `open_learning_db`: builds the learning database's pool with exactly one connection. See [`docs/DATABASE.md`](../../docs/DATABASE.md). | desktop, Android |
| `backup/` | Automatic backup: the folder the learner chose (picked here, remembered in `backup-folder.txt`) `backup_pending_folder`, `backup_recheck_folder` and `backup_program_path` for the window that explains a folder the system refused, and `backup_list`, `backup_write`, `backup_remove` and `backup_read` on files named exactly `kanatype-backup-YYYY-MM-DDThhmmssZ.json` in it. The webview never passes a path. What to back up and when is `src/lib/storage/autoBackup.ts`. | desktop |
| `discord/` | Discord Rich Presence on a worker thread; a missing or frozen Discord never slows the app. | desktop |
| `mcp/` | The local bridge for AI assistants: socket, token, strict wire format. Security-relevant; read [`docs/MCP_THREAT_MODEL.md`](../../docs/MCP_THREAT_MODEL.md) first. | desktop |
| `update/` | `install_kind` (can this copy update itself?) and `mobile` (verifies a downloaded APK's signature before the Android installer sees it). | all / Android |
| `window.rs` | What the window remembers between launches, and shrinking it to fit a small screen. | desktop |
| `backup_android.rs` | Registers the Kotlin `BackupFolderPlugin` (`gen/android/.../BackupFolderPlugin.kt`), which does the same job through Android's folder picker and a persisted permission to that one folder. | Android |
| `mobile_stubs.rs` | Do-nothing versions of the desktop-only commands (AI assistants, Discord, backup), so the frontend's calls stay valid on Android. | Android |

## Conventions

- **Command names are the contract with the frontend.** `invoke("open_learning_db")` and friends are strings in
  TypeScript; renaming a command or moving it between modules is safe only if the function name stays. Add a
  command in its area's module and register it in `generate_handler!` in `lib.rs`; if it exists on desktop
  only, add a stand-in to `mobile_stubs.rs`.
- **Desktop-only code is behind `#[cfg(desktop)]`**, Android-only behind `#[cfg(target_os = "android")]`. Build
  both: `cargo clippy --locked --all-targets -- -D warnings`, and the Android library target
  (`--lib --target aarch64-linux-android`) with the NDK's clang as the linker.
- **Pure logic is separated from I/O and tested**: for example `mcp/wire.rs` has no sockets, and
  `update/install_kind.rs` takes the marker and path as arguments. Tests sit in a `#[cfg(test)] mod tests` at the
  bottom of the file.
- **Nothing here opens a network port.** The AI bridge uses a user-only local socket or named pipe.
- Document every item (`///`) and every module (`//!`); a comment says what the code cannot show: units, error
  cases, side effects, which platform.
