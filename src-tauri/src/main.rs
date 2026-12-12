// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // `kanatype --mcp` is the helper an AI assistant starts: no window, speaks MCP on stdio.
    #[cfg(desktop)]
    if std::env::args().nth(1).as_deref() == Some("--mcp") {
        std::process::exit(kanatype_lib::run_mcp_helper());
    }
    kanatype_lib::run()
}
