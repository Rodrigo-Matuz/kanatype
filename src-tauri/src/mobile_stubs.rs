//! Stand-ins for the desktop-only commands, compiled on Android only.
//!
//! The frontend calls these commands on every platform; registering a version that does nothing
//! keeps each `invoke` call valid on a phone, where AI assistants and the Discord status do not
//! exist. The real ones are in `mcp::bridge` and `discord`.

/// Stand-in for the desktop command: does nothing and returns `Ok(())`. Built when not on desktop.
#[tauri::command]
pub fn mcp_set_enabled(_enabled: bool) -> Result<(), String> {
    Ok(())
}
/// Stand-in for the desktop command: always `None`, as there is no helper program to point to.
#[tauri::command]
pub fn mcp_info() -> Option<String> {
    None
}
/// Stand-in for the desktop command: writes nothing and always returns `Err` saying AI assistants
/// exist on desktop only.
#[tauri::command]
pub fn mcp_write_guide(_text: String) -> Result<String, String> {
    Err("AI assistants exist on desktop only.".into())
}
/// Stand-in for the desktop command: ignores the value.
#[tauri::command]
pub fn mcp_ready(_ready: bool) {}
/// Stand-in for the desktop command: ignores the reply and returns `false`, as nothing is waiting.
#[tauri::command]
pub fn mcp_reply(
    _id: u64,
    _ok: bool,
    _result: Option<serde_json::Value>,
    _code: Option<String>,
    _message: Option<String>,
) -> bool {
    false
}
/// Stand-in for the desktop command: does nothing.
#[tauri::command]
pub fn mcp_attention() {}

/// The desktop backup commands. Android has its own plugin (`backup_android`, called as
/// `android-backup`), so the page never calls these there; they only keep the command names valid.
/// Every call says there is no folder.
pub mod backup {
    #[tauri::command]
    pub fn backup_folder() -> Option<String> {
        None
    }
    #[tauri::command]
    pub fn backup_choose_folder(_title: Option<String>) -> Result<Option<String>, String> {
        Ok(None)
    }
    #[tauri::command]
    pub fn backup_clear_folder() -> Result<(), String> {
        Ok(())
    }
    #[tauri::command]
    pub fn backup_list() -> Result<Vec<serde_json::Value>, String> {
        Err("no-folder".into())
    }
    #[tauri::command]
    pub fn backup_write(_name: String, _contents: String) -> Result<(), String> {
        Err("no-folder".into())
    }
    #[tauri::command]
    pub fn backup_remove(_name: String) -> Result<(), String> {
        Err("no-folder".into())
    }
    #[tauri::command]
    pub fn backup_read(_name: String) -> Result<String, String> {
        Err("no-folder".into())
    }
    #[tauri::command]
    pub fn backup_pending_folder() -> Option<String> {
        None
    }
    #[tauri::command]
    pub fn backup_recheck_folder() -> Result<String, String> {
        Err("no-folder".into())
    }
    #[tauri::command]
    pub fn backup_program_path() -> Option<String> {
        None
    }
}

/// Discord status exists on desktop only; these keep the command names valid elsewhere.
pub mod discord {
    /// Stand-in for the desktop command: does nothing.
    #[tauri::command]
    pub fn discord_set_enabled(_enabled: bool) {}
    /// Stand-in for the desktop command: ignores the payload.
    #[tauri::command]
    pub fn discord_update(_payload: Option<serde_json::Value>) {}
}
