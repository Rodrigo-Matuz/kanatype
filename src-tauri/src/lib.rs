mod install_kind;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().plugin(tauri_plugin_opener::init());
    // The updater plugin is desktop-only; mobile updates go through their own channels
    // (docs/IN_APP_UPDATER_PLAN.md).
    #[cfg(desktop)]
    let builder = builder
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init());
    builder
        .invoke_handler(tauri::generate_handler![install_kind::install_kind])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
