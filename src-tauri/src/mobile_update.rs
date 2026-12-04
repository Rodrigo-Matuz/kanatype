//! Android self-update helpers. Downloading and installing happen in the Kotlin
//! InstallerPlugin; this module registers it and verifies a downloaded APK's updater signature
//! (the same Minisign key as the desktop updater) before the installer may see it.

use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use std::path::Path;

/// Verifies `data` against a base64 `.sig` (as written by `tauri signer sign`) and the base64
/// public key from tauri.conf.json.
pub fn verify_signature(pubkey: &str, signature: &str, data: &[u8]) -> Result<(), String> {
    let decode = |text: &str| -> Result<String, String> {
        let bytes = STANDARD.decode(text.trim()).map_err(|e| e.to_string())?;
        String::from_utf8(bytes).map_err(|e| e.to_string())
    };
    let key = PublicKey::decode(&decode(pubkey)?).map_err(|e| e.to_string())?;
    let signature = Signature::decode(&decode(signature)?).map_err(|e| e.to_string())?;
    key.verify(data, &signature, true)
        .map_err(|_| "The update's signature is not valid".to_string())
}

/// Only files directly inside the app's private `updates` cache may be verified (and so
/// installed).
pub fn in_updates_dir(cache: &Path, file: &Path) -> bool {
    let (Ok(dir), Ok(file)) = (cache.join("updates").canonicalize(), file.canonicalize()) else {
        return false;
    };
    file.parent() == Some(dir.as_path()) && file.extension().is_some_and(|ext| ext == "apk")
}

#[cfg(target_os = "android")]
pub fn init<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("android-installer")
        .setup(|_app, api| {
            api.register_android_plugin("me.matuz.kanatype", "InstallerPlugin")?;
            Ok(())
        })
        .build()
}

/// Lets the page match the status/navigation bar icon colour to its theme (SystemBarsPlugin.kt).
#[cfg(target_os = "android")]
pub fn system_bars<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    tauri::plugin::Builder::new("android-system-bars")
        .setup(|_app, api| {
            api.register_android_plugin("me.matuz.kanatype", "SystemBarsPlugin")?;
            Ok(())
        })
        .build()
}

#[tauri::command]
pub async fn verify_update(
    app: tauri::AppHandle,
    path: String,
    signature: String,
) -> Result<(), String> {
    use tauri::Manager;
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    let file = Path::new(&path);
    if !in_updates_dir(&cache, file) {
        return Err("Not a downloaded update".into());
    }
    let pubkey = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|updater| updater.get("pubkey"))
        .and_then(|key| key.as_str())
        .ok_or("No updater public key")?
        .to_string();
    let data = std::fs::read(file).map_err(|e| e.to_string())?;
    verify_signature(&pubkey, &signature, &data)
}

#[cfg(test)]
mod tests {
    use super::*;

    // Throwaway key generated with `tauri signer generate`, never used for releases.
    const TEST_PUBKEY: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IG1pbmlzaWduIHB1YmxpYyBrZXk6IEEzQjc3M0U1RkNFNUUyMTQKUldRVTR1WDg1WE8zbzhkSUFTZkRGcG4vY1U4bjJJRmZaRXNaTmZiNVR1ZUFPNmdUV3JXbW9mUGwK";
    const TEST_SIG: &str = "dW50cnVzdGVkIGNvbW1lbnQ6IHNpZ25hdHVyZSBmcm9tIHRhdXJpIHNlY3JldCBrZXkKUlVRVTR1WDg1WE8zb3pkdW9mWE9TNmZsVnJwNWVBTDV5NURwVENUYlpFKy9MdmRPU1o1cG11QllzUHQreGJHYUtTdXdYalNxeXQ5blR3Tkt4eFVzWmdRYTRzMVNEdlNvc3cwPQp0cnVzdGVkIGNvbW1lbnQ6IHRpbWVzdGFtcDoxNzk2NDIzNzgyCWZpbGU6ZGF0YS5hcGsKM3pwRCthbGdCc050S1RKM01mK1FQajU3OUZtc293K211N3JyOW5vcG5hSzl0citIdUp6cUdWbm9HRHVqR3dKOUdVUWJkeXgyT2wybkVVdGIyNFRUQ2c9PQo=";

    #[test]
    fn accepts_a_tauri_signer_signature_and_rejects_tampering() {
        assert!(verify_signature(TEST_PUBKEY, TEST_SIG, b"kanatype test apk").is_ok());
        assert!(verify_signature(TEST_PUBKEY, TEST_SIG, b"kanatype test apk!").is_err());
    }

    #[test]
    fn rejects_bad_signatures_and_paths_outside_the_cache() {
        let pubkey = STANDARD.encode(
            "untrusted comment: test\nRWQf6LRCGA9i59SLOFxz6NxvASXDJeRtuZykwQepbDEGt87ig1BNpWaE\n",
        );
        assert!(verify_signature(&pubkey, "bm90IGEgc2lnbmF0dXJl", b"apk").is_err());

        let cache = std::env::temp_dir().join("kanatype-cache-test");
        let updates = cache.join("updates");
        std::fs::create_dir_all(&updates).unwrap();
        let inside = updates.join("KanataType.apk");
        let outside = cache.join("KanataType.apk");
        std::fs::write(&inside, b"x").unwrap();
        std::fs::write(&outside, b"x").unwrap();
        assert!(in_updates_dir(&cache, &inside));
        assert!(!in_updates_dir(&cache, &outside));
        assert!(!in_updates_dir(&cache, &updates.join("../KanataType.apk")));
        std::fs::remove_dir_all(cache).unwrap();
    }
}
