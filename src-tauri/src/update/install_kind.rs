//! How this copy of KanaType was installed, so the frontend knows whether it may update
//! itself or should only tell the user (src/lib/update/updater.ts). Read-only: it never
//! writes, launches or elevates anything.

#[cfg(any(target_os = "linux", test))]
use std::path::Path;

/// True when `marker` (the `KANATYPE_INSTALL_KIND` value) is "nix" or the executable is under
/// `/nix/store`. Built on Linux and in tests only.
#[cfg(any(target_os = "linux", test))]
fn is_nix(marker: Option<&str>, exe: Option<&Path>) -> bool {
    marker == Some("nix") || exe.is_some_and(|path| path.starts_with("/nix/store"))
}

/// An AppImage is only ours to replace if the file and its directory are writable.
#[cfg(any(target_os = "linux", test))]
fn appimage_kind(path: Option<&Path>) -> &'static str {
    let writable = |path: &Path| {
        std::fs::metadata(path)
            .map(|meta| !meta.permissions().readonly())
            .unwrap_or(false)
    };
    match path {
        Some(file) if writable(file) && file.parent().is_some_and(writable) => "appimage",
        _ => "appimage-readonly",
    }
}

/// How this copy was installed: "nsis", "msi", "deb", "rpm", "appimage", "appimage-readonly", "nix"
/// or "unknown". Debug builds and unrecognised bundles give "unknown"; on Linux it reads the
/// `KANATYPE_INSTALL_KIND` and `APPIMAGE` variables and checks file permissions, and writes
/// nothing.
#[tauri::command]
pub fn install_kind() -> &'static str {
    // Development builds never update themselves.
    if cfg!(debug_assertions) {
        return "unknown";
    }
    #[cfg(target_os = "linux")]
    {
        // The Nix flake repackages the .deb, so its bundle stamp says "deb"; the flake's
        // wrapper sets KANATYPE_INSTALL_KIND=nix, and the store path is a fallback.
        let marker = std::env::var("KANATYPE_INSTALL_KIND").ok();
        let exe = std::env::current_exe().ok();
        if is_nix(marker.as_deref(), exe.as_deref()) {
            return "nix";
        }
    }
    use tauri::utils::{config::BundleType, platform::bundle_type};
    match bundle_type() {
        Some(BundleType::Nsis) => "nsis",
        Some(BundleType::Msi) => "msi",
        Some(BundleType::Deb) => "deb",
        Some(BundleType::Rpm) => "rpm",
        #[cfg(target_os = "linux")]
        Some(BundleType::AppImage) => {
            appimage_kind(std::env::var_os("APPIMAGE").as_deref().map(Path::new))
        }
        _ => "unknown",
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn nix_is_detected_by_marker_or_store_path() {
        assert!(is_nix(Some("nix"), None));
        assert!(is_nix(
            None,
            Some(Path::new("/nix/store/abc-kanatype/bin/kanatype"))
        ));
        assert!(!is_nix(None, Some(Path::new("/usr/bin/kanatype"))));
        assert!(!is_nix(Some("deb"), None));
    }

    #[test]
    fn appimage_needs_a_writable_file() {
        assert_eq!(appimage_kind(None), "appimage-readonly");
        let missing = std::env::temp_dir().join("kanatype-missing.AppImage");
        assert_eq!(appimage_kind(Some(&missing)), "appimage-readonly");
        let file = std::env::temp_dir().join("kanatype-test.AppImage");
        std::fs::write(&file, b"").unwrap();
        assert_eq!(appimage_kind(Some(&file)), "appimage");
        std::fs::remove_file(file).unwrap();
    }
}
