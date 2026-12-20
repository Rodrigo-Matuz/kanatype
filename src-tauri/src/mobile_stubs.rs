//! Stand-ins for the desktop-only commands, compiled on Android only.
//!
//! The frontend calls these commands on every platform; registering a version that does nothing
//! keeps each `invoke` call valid on a phone, where AI assistants and the Discord status do not
//! exist. The real ones are in `mcp::bridge` and `discord`.

#[tauri::command]
pub fn mcp_set_enabled(_enabled: bool) -> Result<(), String> {
    Ok(())
}
#[tauri::command]
pub fn mcp_info() -> Option<String> {
    None
}
#[tauri::command]
pub fn mcp_write_guide(_text: String) -> Result<String, String> {
    Err("AI assistants exist on desktop only.".into())
}
#[tauri::command]
pub fn mcp_ready(_ready: bool) {}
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
#[tauri::command]
pub fn mcp_attention() {}

/// Discord status exists on desktop only; these keep the command names valid elsewhere.
pub mod discord {
    #[tauri::command]
    pub fn discord_set_enabled(_enabled: bool) {}
    #[tauri::command]
    pub fn discord_update(_payload: Option<serde_json::Value>) {}
}
