mod install_kind;
mod learning_db;
mod mobile_update;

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
/// AI assistants exist on desktop only; these keep the command names valid elsewhere.
#[cfg(not(desktop))]
#[tauri::command]
fn mcp_set_enabled(_enabled: bool) -> Result<(), String> {
    Ok(())
}
#[cfg(not(desktop))]
#[tauri::command]
fn mcp_info() -> Option<String> {
    None
}
#[cfg(not(desktop))]
#[tauri::command]
fn mcp_write_guide(_text: String) -> Result<String, String> {
    Err("AI assistants exist on desktop only.".into())
}
#[cfg(not(desktop))]
#[tauri::command]
fn mcp_ready(_ready: bool) {}
#[cfg(not(desktop))]
#[tauri::command]
fn mcp_reply(
    _id: u64,
    _ok: bool,
    _result: Option<serde_json::Value>,
    _code: Option<String>,
    _message: Option<String>,
) -> bool {
    false
}
#[cfg(not(desktop))]
#[tauri::command]
fn mcp_attention() {}
/// Discord status exists on desktop only; these keep the command names valid elsewhere.
#[cfg(not(desktop))]
mod discord {
    #[tauri::command]
    pub fn discord_set_enabled(_enabled: bool) {}
    #[tauri::command]
    pub fn discord_update(_payload: Option<serde_json::Value>) {}
}

/// What the window remembers between launches. On Linux the window reports itself as maximised
/// from the moment it opens (even a floating one on Wayland), so remembering that would reopen
/// every window maximised; size and position are kept, "maximised" is not.
#[cfg(desktop)]
fn window_state_flags() -> tauri_plugin_window_state::StateFlags {
    use tauri_plugin_window_state::StateFlags;
    if cfg!(target_os = "linux") {
        StateFlags::SIZE | StateFlags::POSITION
    } else {
        StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    // The local learning database (src/lib/storage). The plugin serves the queries; the pool itself is
    // opened by `learning_db::open_learning_db` so that it is a single connection.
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
                .with_state_flags(window_state_flags())
                .build(),
        )
        .setup(|app| {
            use tauri::Manager;
            if let Some(window) = app.get_webview_window("main") {
                // Best effort: a failure here must not stop the app from opening.
                let _ = fit_to_screen(&window);
            }
            Ok(())
        });
    #[cfg(target_os = "android")]
    let builder = builder
        .plugin(mobile_update::init())
        .plugin(mobile_update::system_bars());
    builder
        .invoke_handler(tauri::generate_handler![
            install_kind::install_kind,
            learning_db::open_learning_db,
            mobile_update::verify_update,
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

/// The default window (1120x820) or a remembered one can be larger than a small or newly
/// connected screen: shrink it to fit the work area and centre it.
#[cfg(desktop)]
fn fit_to_screen(window: &tauri::WebviewWindow) -> tauri::Result<()> {
    // A restored maximized window is slightly larger than the work area (its borders sit
    // off-screen); resizing it would un-maximize it.
    if window.is_maximized()? || window.is_fullscreen()? {
        return Ok(());
    }
    let Some(monitor) = window.current_monitor()? else {
        return Ok(());
    };
    let area = monitor.work_area().size;
    let size = window.outer_size()?;
    if size.width <= area.width && size.height <= area.height {
        return Ok(());
    }
    let (width, height) = fitted(size.width, size.height, area.width, area.height);
    window.set_size(tauri::PhysicalSize::new(width, height))?;
    window.center()
}

/// At most 95% of the work area in each direction, never larger than the requested size.
#[cfg(any(desktop, test))]
fn fitted(width: u32, height: u32, area_width: u32, area_height: u32) -> (u32, u32) {
    (
        width.min(area_width / 20 * 19),
        height.min(area_height / 20 * 19),
    )
}

#[cfg(test)]
mod tests {
    use super::fitted;

    #[test]
    fn windows_shrink_to_fit_small_screens_only() {
        assert_eq!(fitted(1120, 820, 1920, 1040), (1120, 820));
        assert_eq!(fitted(1120, 820, 1366, 728), (1120, 684));
        assert_eq!(fitted(1120, 820, 1000, 700), (950, 665));
    }
}
