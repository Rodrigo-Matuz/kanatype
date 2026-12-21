//! Automatic local backups, desktop only: a folder the learner picks, and the few calls the webview
//! may make on it.
//!
//! The webview never names a path. The folder is chosen here, through the system folder picker, and
//! kept in `backup-folder.txt` in the app's config folder; every other command works inside that one
//! folder, on files whose names match `kanatype-backup-YYYY-MM-DDThhmmssZ.json` exactly. So a
//! compromised page could write, read or delete backups of that shape in the learner's folder and
//! nothing else, and the app needs no wider file permission. Nothing is written until the learner
//! has chosen a folder, and the backups stay where they are when the app is uninstalled.
//!
//! What goes in a backup, when it is written and how many are kept is decided by the frontend
//! (`src/lib/storage/autoBackup.ts`); this module only touches files.

use serde::Serialize;
use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::Mutex;
use tauri::{AppHandle, Manager};
use tauri_plugin_dialog::DialogExt;

/// Where the chosen folder is remembered, inside the app's config folder.
const POINTER_FILE: &str = "backup-folder.txt";
const PREFIX: &str = "kanatype-backup-";
const SUFFIX: &str = "Z.json";
/// A backup is the learner's own texts, cards and history as JSON. Refuse anything larger.
const MAX_BYTES: u64 = 256 * 1024 * 1024;
/// A file written and removed to find out whether the folder accepts files.
const PROBE_FILE: &str = ".kanatype-write-test";

/// A folder the learner picked that refused a file (Windows' Controlled folder access, a read-only
/// folder). It is kept here, not saved as the backup folder, so that `backup_recheck_folder` can try it
/// again after the learner has allowed KanaType; the webview never names a path.
static PENDING: Mutex<Option<PathBuf>> = Mutex::new(None);

/// A backup file as the webview sees it.
#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct BackupFile {
    /// The file name, for example `kanatype-backup-2026-12-19T203015Z.json`.
    pub name: String,
    pub size: u64,
    /// When the file was last changed, in milliseconds since 1970 (0 when unknown).
    pub modified_ms: u64,
}

/// Whether `name` is exactly `kanatype-backup-YYYY-MM-DDThhmmssZ.json`: the only file names this
/// module reads, writes or deletes. No path separators can pass, so a name never leaves the folder.
fn is_backup_name(name: &str) -> bool {
    let Some(rest) = name
        .strip_prefix(PREFIX)
        .and_then(|rest| rest.strip_suffix(SUFFIX))
    else {
        return false;
    };
    // YYYY-MM-DDThhmmss
    let shape = b"dddd-dd-ddTdddddd";
    rest.len() == shape.len()
        && rest.bytes().zip(shape).all(|(byte, kind)| match kind {
            b'd' => byte.is_ascii_digit(),
            other => byte == *other,
        })
}

/// The folder remembered from an earlier choice, if the file exists and holds an absolute path.
fn saved_folder(config: &Path) -> Option<PathBuf> {
    let text = fs::read_to_string(config.join(POINTER_FILE)).ok()?;
    let path = PathBuf::from(text.trim());
    path.is_absolute().then_some(path)
}

/// Remembers `folder` as the place backups go.
fn save_folder(config: &Path, folder: &Path) -> Result<(), String> {
    fs::create_dir_all(config).map_err(io_error)?;
    fs::write(
        config.join(POINTER_FILE),
        folder.to_string_lossy().as_bytes(),
    )
    .map_err(io_error)
}

/// Forgets the folder. A missing pointer is fine. The backups themselves are not touched.
fn forget_folder(config: &Path) -> Result<(), String> {
    match fs::remove_file(config.join(POINTER_FILE)) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(io_error(error)),
    }
}

/// Fails with `not-writable` unless a file can be created in `dir` and removed again.
fn check_writable(dir: &Path) -> Result<(), String> {
    let probe = dir.join(PROBE_FILE);
    fs::write(&probe, b"").map_err(|_| "not-writable".to_string())?;
    let _ = fs::remove_file(&probe);
    Ok(())
}

/// A short, stable error text for a failed file operation. The frontend shows its own wording.
fn io_error(error: std::io::Error) -> String {
    format!("io: {error}")
}

/// Fails with `folder-missing` when the folder is gone (a drive that is not plugged in).
fn existing(dir: &Path) -> Result<&Path, String> {
    if dir.is_dir() {
        Ok(dir)
    } else {
        Err("folder-missing".into())
    }
}

/// The backups in `dir`, newest name first. Other files, folders and look-alikes are ignored.
fn list_in(dir: &Path) -> Result<Vec<BackupFile>, String> {
    let mut found = Vec::new();
    for entry in fs::read_dir(existing(dir)?).map_err(io_error)? {
        let entry = entry.map_err(io_error)?;
        let Some(name) = entry.file_name().to_str().map(str::to_owned) else {
            continue;
        };
        if !is_backup_name(&name) {
            continue;
        }
        let Ok(meta) = entry.metadata() else { continue };
        if !meta.is_file() {
            continue;
        }
        let modified_ms = meta
            .modified()
            .ok()
            .and_then(|time| time.duration_since(std::time::UNIX_EPOCH).ok())
            .map_or(0, |since| since.as_millis() as u64);
        found.push(BackupFile {
            name,
            size: meta.len(),
            modified_ms,
        });
    }
    found.sort_by(|a, b| b.name.cmp(&a.name));
    Ok(found)
}

/// Writes `contents` as `name` in `dir`: to a temporary file first, then renamed over the final
/// name, so a crash or a full disk never leaves a half-written backup under a backup's name.
fn write_in(dir: &Path, name: &str, contents: &str) -> Result<(), String> {
    if !is_backup_name(name) {
        return Err("bad-name".into());
    }
    if contents.len() as u64 > MAX_BYTES {
        return Err("too-large".into());
    }
    let dir = existing(dir)?;
    let temp = dir.join(format!(".{name}.tmp"));
    let result = (|| {
        let mut file = fs::File::create(&temp)?;
        file.write_all(contents.as_bytes())?;
        file.sync_all()?;
        fs::rename(&temp, dir.join(name))
    })();
    if let Err(error) = result {
        let _ = fs::remove_file(&temp);
        return Err(write_error(error));
    }
    Ok(())
}

/// The error for a failed write: `not-writable` when the system refused (permissions, Windows' Controlled
/// folder access), so the page can explain it, else the plain `io:` text.
fn write_error(error: std::io::Error) -> String {
    if error.kind() == std::io::ErrorKind::PermissionDenied {
        "not-writable".to_string()
    } else {
        io_error(error)
    }
}

/// Deletes the backup `name` from `dir`. A file that is already gone is fine.
fn remove_in(dir: &Path, name: &str) -> Result<(), String> {
    if !is_backup_name(name) {
        return Err("bad-name".into());
    }
    match fs::remove_file(existing(dir)?.join(name)) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(io_error(error)),
    }
}

/// The text of the backup `name` in `dir`, refusing anything over the size limit.
fn read_in(dir: &Path, name: &str) -> Result<String, String> {
    if !is_backup_name(name) {
        return Err("bad-name".into());
    }
    let path = existing(dir)?.join(name);
    if fs::metadata(&path).map_err(io_error)?.len() > MAX_BYTES {
        return Err("too-large".into());
    }
    fs::read_to_string(path).map_err(io_error)
}

/// The app's config folder, where the pointer file lives.
fn config_dir(app: &AppHandle) -> Result<PathBuf, String> {
    app.path().app_config_dir().map_err(|e| e.to_string())
}

/// The chosen folder, or `no-folder` when none has been chosen.
fn chosen(app: &AppHandle) -> Result<PathBuf, String> {
    saved_folder(&config_dir(app)?).ok_or_else(|| "no-folder".to_string())
}

/// The folder backups go to, or null when automatic backup is off. It may no longer exist.
#[tauri::command]
pub fn backup_folder(app: AppHandle) -> Option<String> {
    let config = config_dir(&app).ok()?;
    saved_folder(&config).map(|path| path.to_string_lossy().into_owned())
}

/// Opens the system folder picker (titled `title`) and remembers the folder that was picked.
/// Returns its path, or null when the learner cancelled. Fails with `not-writable` when a file
/// cannot be created there, and then forgets nothing.
#[tauri::command]
pub async fn backup_choose_folder(
    app: AppHandle,
    title: Option<String>,
) -> Result<Option<String>, String> {
    let config = config_dir(&app)?;
    let picker = app.clone();
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let mut dialog = picker.dialog().file().set_can_create_directories(true);
        if let Some(title) = title {
            dialog = dialog.set_title(title);
        }
        dialog.blocking_pick_folder()
    })
    .await
    .map_err(|e| e.to_string())?;
    let Some(picked) = picked else {
        return Ok(None);
    };
    let path = picked.into_path().map_err(|e| e.to_string())?;
    let mut pending = PENDING.lock().map_err(|e| e.to_string())?;
    if let Err(refused) = check_writable(&path) {
        // Kept for `backup_recheck_folder`, so the learner can allow KanaType and try again.
        *pending = Some(path);
        return Err(refused);
    }
    *pending = None;
    save_folder(&config, &path)?;
    Ok(Some(path.to_string_lossy().into_owned()))
}

/// The folder that refused a file when it was picked, if the learner has not yet fixed or replaced it.
/// Shown in the permission window; it is not a backup folder yet.
#[tauri::command]
pub fn backup_pending_folder() -> Option<String> {
    let pending = PENDING.lock().ok()?;
    pending
        .as_ref()
        .map(|path| path.to_string_lossy().into_owned())
}

/// Tries the folder that refused a file (or, with none pending, the chosen one) again. On success a
/// pending folder becomes the backup folder, and its path is returned. Fails with `not-writable` while
/// the system still refuses, `folder-missing` or `no-folder`.
#[tauri::command]
pub fn backup_recheck_folder(app: AppHandle) -> Result<String, String> {
    let config = config_dir(&app)?;
    let mut pending = PENDING.lock().map_err(|e| e.to_string())?;
    recheck_in(&config, &mut pending).map(|path| path.to_string_lossy().into_owned())
}

/// The path of this program, for the permission window: it names what to allow in Windows Security.
#[tauri::command]
pub fn backup_program_path() -> Option<String> {
    std::env::current_exe()
        .ok()
        .map(|path| path.to_string_lossy().into_owned())
}

/// The work of `backup_recheck_folder`, with the pending folder passed in so it can be tested.
fn recheck_in(config: &Path, pending: &mut Option<PathBuf>) -> Result<PathBuf, String> {
    let folder = pending
        .clone()
        .or_else(|| saved_folder(config))
        .ok_or_else(|| "no-folder".to_string())?;
    existing(&folder)?;
    check_writable(&folder)?;
    if pending.is_some() {
        save_folder(config, &folder)?;
        *pending = None;
    }
    Ok(folder)
}

/// Switches automatic backup off by forgetting the folder. The backups stay where they are.
#[tauri::command]
pub fn backup_clear_folder(app: AppHandle) -> Result<(), String> {
    forget_folder(&config_dir(&app)?)
}

/// The backups in the chosen folder, newest first. Fails with `no-folder` or `folder-missing`.
#[tauri::command]
pub fn backup_list(app: AppHandle) -> Result<Vec<BackupFile>, String> {
    list_in(&chosen(&app)?)
}

/// Writes one backup into the chosen folder under `name` (see `is_backup_name`), replacing a file
/// of that name. Fails with `no-folder`, `folder-missing`, `bad-name` or `too-large`.
#[tauri::command]
pub fn backup_write(app: AppHandle, name: String, contents: String) -> Result<(), String> {
    write_in(&chosen(&app)?, &name, &contents)
}

/// Deletes one backup (see `is_backup_name`) from the chosen folder.
#[tauri::command]
pub fn backup_remove(app: AppHandle, name: String) -> Result<(), String> {
    remove_in(&chosen(&app)?, &name)
}

/// The text of one backup in the chosen folder.
#[tauri::command]
pub fn backup_read(app: AppHandle, name: String) -> Result<String, String> {
    read_in(&chosen(&app)?, &name)
}

#[cfg(test)]
mod tests {
    use super::*;

    /// A fresh folder in the scratch area, removed with everything in it when dropped.
    struct TempDir(PathBuf);

    impl TempDir {
        fn new(label: &str) -> Self {
            let path = std::env::temp_dir().join(format!(
                "kanatype-backup-test-{}-{label}",
                std::process::id()
            ));
            let _ = fs::remove_dir_all(&path);
            fs::create_dir_all(&path).unwrap();
            TempDir(path)
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    const NAME: &str = "kanatype-backup-2026-12-19T203015Z.json";

    #[test]
    fn only_the_exact_backup_name_is_accepted() {
        assert!(is_backup_name(NAME));
        for bad in [
            "",
            "kanatype-backup-2026-12-19T203015Z.json.tmp",
            "kanatype-backup-2026-12-19T20301Z.json",
            "kanatype-backup-2026-12-19T2030155Z.json",
            "kanatype-backup-2026-12-19 203015Z.json",
            "kanatype-backup-2026-12-19T20301xZ.json",
            "kanatype-history-2026-12-19.json",
            "../kanatype-backup-2026-12-19T203015Z.json",
            "sub/kanatype-backup-2026-12-19T203015Z.json",
            "sub\\kanatype-backup-2026-12-19T203015Z.json",
            "KANATYPE-BACKUP-2026-12-19T203015Z.json",
        ] {
            assert!(!is_backup_name(bad), "{bad:?} must be refused");
        }
    }

    #[test]
    fn the_folder_is_remembered_and_forgotten() {
        let config = TempDir::new("pointer");
        assert_eq!(saved_folder(&config.0), None);
        let folder = std::env::temp_dir().join("somewhere");
        save_folder(&config.0, &folder).unwrap();
        assert_eq!(saved_folder(&config.0), Some(folder));
        forget_folder(&config.0).unwrap();
        assert_eq!(saved_folder(&config.0), None);
        forget_folder(&config.0).unwrap();
    }

    #[test]
    fn a_refused_folder_becomes_the_backup_folder_once_it_accepts_files() {
        let config = TempDir::new("recheck-config");
        let folder = TempDir::new("recheck-folder");
        let mut pending = Some(folder.0.clone());
        // Nothing saved yet; the folder accepts files now, so the recheck saves it and clears the pending one.
        assert_eq!(recheck_in(&config.0, &mut pending), Ok(folder.0.clone()));
        assert_eq!(pending, None);
        assert_eq!(saved_folder(&config.0), Some(folder.0.clone()));
        // With none pending it checks the saved folder and changes nothing.
        assert_eq!(recheck_in(&config.0, &mut pending), Ok(folder.0.clone()));
    }

    #[test]
    fn a_recheck_with_no_folder_or_a_missing_one_says_so() {
        let config = TempDir::new("recheck-none");
        let mut none = None;
        assert_eq!(
            recheck_in(&config.0, &mut none),
            Err("no-folder".to_string())
        );
        let mut gone = Some(config.0.join("not-there"));
        assert_eq!(
            recheck_in(&config.0, &mut gone),
            Err("folder-missing".to_string())
        );
        // A folder that is still missing stays pending: nothing was saved.
        assert!(gone.is_some());
        assert_eq!(saved_folder(&config.0), None);
    }

    #[test]
    fn a_refusal_by_the_system_is_not_writable() {
        use std::io::{Error, ErrorKind};
        assert_eq!(
            write_error(Error::from(ErrorKind::PermissionDenied)),
            "not-writable"
        );
        assert!(write_error(Error::from(ErrorKind::StorageFull)).starts_with("io: "));
    }

    #[test]
    fn a_relative_or_empty_pointer_is_ignored() {
        let config = TempDir::new("relative");
        for text in ["", "  \n", "backups", "../backups"] {
            fs::write(config.0.join(POINTER_FILE), text).unwrap();
            assert_eq!(saved_folder(&config.0), None, "{text:?}");
        }
    }

    #[test]
    fn a_written_backup_is_listed_read_and_removed() {
        let dir = TempDir::new("roundtrip");
        write_in(&dir.0, NAME, "{\"a\":1}").unwrap();
        let listed = list_in(&dir.0).unwrap();
        assert_eq!(listed.len(), 1);
        assert_eq!(listed[0].name, NAME);
        assert_eq!(listed[0].size, 7);
        assert_eq!(read_in(&dir.0, NAME).unwrap(), "{\"a\":1}");
        write_in(&dir.0, NAME, "{}").unwrap();
        assert_eq!(read_in(&dir.0, NAME).unwrap(), "{}");
        remove_in(&dir.0, NAME).unwrap();
        remove_in(&dir.0, NAME).unwrap();
        assert!(list_in(&dir.0).unwrap().is_empty());
    }

    #[test]
    fn the_listing_is_newest_name_first_and_ignores_other_files() {
        let dir = TempDir::new("listing");
        let older = "kanatype-backup-2026-12-01T000000Z.json";
        let newer = "kanatype-backup-2026-12-19T203015Z.json";
        write_in(&dir.0, older, "{}").unwrap();
        write_in(&dir.0, newer, "{}").unwrap();
        fs::write(dir.0.join("notes.txt"), "mine").unwrap();
        fs::write(dir.0.join("kanatype-history-2026-12-10.json"), "{}").unwrap();
        fs::create_dir(dir.0.join("kanatype-backup-2026-12-20T000000Z.json")).unwrap();
        let names: Vec<String> = list_in(&dir.0)
            .unwrap()
            .into_iter()
            .map(|f| f.name)
            .collect();
        assert_eq!(names, [newer, older]);
    }

    #[test]
    fn nothing_else_is_ever_touched() {
        let dir = TempDir::new("untouched");
        fs::write(dir.0.join("notes.txt"), "mine").unwrap();
        assert_eq!(remove_in(&dir.0, "notes.txt"), Err("bad-name".into()));
        assert_eq!(write_in(&dir.0, "notes.txt", "x"), Err("bad-name".into()));
        assert_eq!(read_in(&dir.0, "notes.txt"), Err("bad-name".into()));
        assert_eq!(
            remove_in(&dir.0, "../kanatype-backup-2026-12-19T203015Z.json"),
            Err("bad-name".into())
        );
        assert_eq!(fs::read_to_string(dir.0.join("notes.txt")).unwrap(), "mine");
    }

    #[test]
    fn a_missing_folder_is_reported_and_nothing_is_created() {
        let dir = TempDir::new("missing");
        let gone = dir.0.join("not-plugged-in");
        assert_eq!(list_in(&gone), Err("folder-missing".into()));
        assert_eq!(write_in(&gone, NAME, "{}"), Err("folder-missing".into()));
        assert_eq!(remove_in(&gone, NAME), Err("folder-missing".into()));
        assert!(!gone.exists());
    }

    #[test]
    fn a_failed_write_leaves_no_temporary_file_and_keeps_the_old_backup() {
        let dir = TempDir::new("atomic");
        write_in(&dir.0, NAME, "{\"old\":true}").unwrap();
        // A directory in the way of the final name makes the rename fail.
        let blocked = "kanatype-backup-2026-12-20T000000Z.json";
        fs::create_dir(dir.0.join(blocked)).unwrap();
        assert!(write_in(&dir.0, blocked, "{}").is_err());
        let hidden: Vec<_> = fs::read_dir(&dir.0)
            .unwrap()
            .filter_map(|e| e.ok())
            .filter(|e| e.file_name().to_string_lossy().ends_with(".tmp"))
            .collect();
        assert!(hidden.is_empty());
        assert_eq!(read_in(&dir.0, NAME).unwrap(), "{\"old\":true}");
    }

    #[test]
    fn a_folder_that_takes_files_is_writable_and_the_probe_is_removed() {
        let dir = TempDir::new("probe");
        check_writable(&dir.0).unwrap();
        assert!(!dir.0.join(PROBE_FILE).exists());
        assert_eq!(
            check_writable(&dir.0.join("nope")),
            Err("not-writable".into())
        );
    }
}
