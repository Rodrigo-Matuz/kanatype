//! Automatic backup on Android: registers the Kotlin `BackupFolderPlugin`.
//!
//! The desktop side (`backup/`) picks and remembers the folder itself. On Android that is Android's
//! own folder picker and a persisted permission, which only Kotlin can ask for, so the whole job is
//! done in `gen/android/.../BackupFolderPlugin.kt` and the page calls it as the `android-backup`
//! plugin (see `androidBackupFolder` in src/lib/storage/autoBackup.ts). Like the desktop commands,
//! it only reads, writes and deletes files named like our backups, in the one folder the learner
//! chose. Nothing else is needed on the Rust side.

/// Registers the Kotlin `BackupFolderPlugin` as the "android-backup" plugin. Android only.
pub fn init<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("android-backup")
        .setup(|_app, api| {
            api.register_android_plugin("me.matuz.kanatype", "BackupFolderPlugin")?;
            Ok(())
        })
        .build()
}
