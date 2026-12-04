fn main() {
    // The Android plugins (self-update, system-bar colours) live in the app's own Android
    // project (gen/android/.../*Plugin.kt); declaring them here generates their permissions.
    tauri_build::try_build(
        tauri_build::Attributes::new()
            .plugin(
                "android-installer",
                tauri_build::InlinedPlugin::new()
                    .commands(&["source", "allowed", "allow", "fetch", "download", "install"]),
            )
            .plugin(
                "android-system-bars",
                tauri_build::InlinedPlugin::new().commands(&["appearance"]),
            ),
    )
    .expect("failed to run tauri-build");
}
