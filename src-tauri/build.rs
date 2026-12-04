fn main() {
    // The Android self-update plugin lives in the app's own Android project
    // (gen/android/.../InstallerPlugin.kt); declaring it here generates its permissions.
    tauri_build::try_build(
        tauri_build::Attributes::new().plugin(
            "android-installer",
            tauri_build::InlinedPlugin::new()
                .commands(&["source", "allowed", "allow", "fetch", "download", "install"]),
        ),
    )
    .expect("failed to run tauri-build");
}
