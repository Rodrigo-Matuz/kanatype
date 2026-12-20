//! The desktop executable: opens the app, or with `--mcp` runs the AI assistants helper.
// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

/// Starts the app. On desktop, `--mcp` as the first argument runs the MCP helper instead and exits
/// with its status code; no window opens.
fn main() {
    // `kanatype --mcp` is the helper an AI assistant starts: no window, speaks MCP on stdio.
    #[cfg(desktop)]
    if std::env::args().nth(1).as_deref() == Some("--mcp") {
        std::process::exit(kanatype_lib::run_mcp_helper());
    }
    kanatype_lib::run()
}
