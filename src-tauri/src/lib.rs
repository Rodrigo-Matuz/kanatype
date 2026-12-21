//! KanaType's native side: the Tauri app builder and the commands the frontend can call.
//!
//! One folder per area: `database` (the single-connection learning database), `backup` (the
//! learner's backup folder, desktop; `backup_android` does it on Android), `discord` (Rich
//! Presence, desktop), `mcp` (the local bridge for AI assistants, desktop), `update` (install kind
//! and the Android installer), plus `window` (size and position, desktop) and `mobile_stubs`
//! (do-nothing versions of the desktop-only commands for Android). See docs/ARCHITECTURE.md.

#[cfg(target_os = "android")]
mod backup_android;
mod database;
#[cfg(not(desktop))]
mod mobile_stubs;
mod update;
#[cfg(any(desktop, test))]
mod window;

#[cfg(desktop)]
mod backup;
#[cfg(desktop)]
mod discord;
#[cfg(desktop)]
mod mcp;
#[cfg(desktop)]
use mcp::bridge::{
    mcp_attention, mcp_info, mcp_ready, mcp_reply, mcp_set_enabled, mcp_write_guide,
};
#[cfg(desktop)]
pub use mcp::run_helper as run_mcp_helper;
#[cfg(not(desktop))]
use mobile_stubs::{
    backup, discord, mcp_attention, mcp_info, mcp_ready, mcp_reply, mcp_set_enabled,
    mcp_write_guide,
};

/// Builds and runs the Tauri app, and returns when it exits. It adds the plugins and every command
/// in `generate_handler!`; on desktop it also stops the Discord and MCP workers at exit. Panics if
/// the app cannot be built. Also the mobile entry point.
#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // The local learning database (src/lib/storage). The plugin serves the queries; the pool itself is
    // opened by `database::open_learning_db` so that it is a single connection.
    let builder = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_sql::Builder::default().build())
        // Saving an export: the system save dialog picks the file, the fs plugin writes it.
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_fs::init());
    // Desktop only: the updater (mobile updates use their own channels, see
    // docs/IN_APP_UPDATER_PLAN.md) and remembering the window's size, position and monitor.
    #[cfg(desktop)]
    let builder = builder
        .manage(discord::DiscordHandle::default())
        .manage(mcp::bridge::McpHandle::default())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .plugin(
            tauri_plugin_window_state::Builder::default()
                .with_state_flags(window::window_state_flags())
                .build(),
        )
        .setup(|app| {
            use tauri::Manager;
            if let Some(window) = app.get_webview_window("main") {
                // Best effort: a failure here must not stop the app from opening.
                let _ = window::fit_to_screen(&window);
            }
            Ok(())
        });
    #[cfg(target_os = "android")]
    let builder = builder
        .plugin(update::mobile::init())
        .plugin(update::mobile::system_bars())
        .plugin(backup_android::init());
    builder
        .invoke_handler(tauri::generate_handler![
            update::install_kind::install_kind,
            database::open_learning_db,
            update::mobile::verify_update,
            backup::backup_folder,
            backup::backup_choose_folder,
            backup::backup_clear_folder,
            backup::backup_list,
            backup::backup_write,
            backup::backup_remove,
            backup::backup_read,
            backup::backup_pending_folder,
            backup::backup_recheck_folder,
            backup::backup_program_path,
            discord::discord_set_enabled,
            discord::discord_update,
            mcp_set_enabled,
            mcp_info,
            mcp_write_guide,
            mcp_ready,
            mcp_reply,
            mcp_attention
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application")
        .run(|app, event| {
            // Quitting takes the Discord status down with it.
            #[cfg(desktop)]
            if let tauri::RunEvent::Exit = event {
                use tauri::Manager;
                app.state::<discord::DiscordHandle>().shutdown();
                app.state::<mcp::bridge::McpHandle>().shutdown();
            }
            #[cfg(not(desktop))]
            let _ = (app, event);
        });
}
