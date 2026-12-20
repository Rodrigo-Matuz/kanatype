//! Android self-update helpers. Downloading and installing happen in the Kotlin
//! InstallerPlugin; this module registers it and verifies a downloaded APK's updater signature
//! (the same Minisign key as the desktop updater) before the installer may see it.

use base64::{engine::general_purpose::STANDARD, Engine};
use minisign_verify::{PublicKey, Signature};
use sha2::{Digest, Sha256};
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

/// Lowercase hex SHA-256 of `data`.
pub fn sha256_hex(data: &[u8]) -> String {
    Sha256::digest(data)
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

/// Reads `file` (which must be a downloaded update, see [`in_updates_dir`]), checks its signature and
/// returns the SHA-256 of the bytes it checked. Blocking: the whole APK is read into memory, so
/// callers on the async runtime must run it with `spawn_blocking`.
pub fn verify_file(
    cache: &Path,
    file: &Path,
    pubkey: &str,
    signature: &str,
) -> Result<String, String> {
    if !in_updates_dir(cache, file) {
        return Err("Not a downloaded update".into());
    }
    let data = std::fs::read(file).map_err(|e| e.to_string())?;
    verify_signature(pubkey, signature, &data)?;
    Ok(sha256_hex(&data))
}

/// The Kotlin plugin, kept so that a verified update can be reported to it (`mark_verified`).
#[cfg(target_os = "android")]
struct InstallerHandle<R: tauri::Runtime>(tauri::plugin::PluginHandle<R>);

/// Registers the Kotlin `InstallerPlugin` as the "android-installer" plugin and keeps its handle
/// for `mark_verified`. Android only.
#[cfg(target_os = "android")]
pub fn init<R: tauri::Runtime>() -> tauri::plugin::TauriPlugin<R> {
    use tauri::Manager;
    tauri::plugin::Builder::new("android-installer")
        .setup(|app, api| {
            let handle = api.register_android_plugin("me.matuz.kanatype", "InstallerPlugin")?;
            app.manage(InstallerHandle(handle));
            Ok(())
        })
        .build()
}

/// Tells the Kotlin installer which file (and bytes) passed verification; its `install` command
/// refuses anything else. Blocks until Kotlin answers.
#[cfg(target_os = "android")]
fn mark_verified(app: &tauri::AppHandle, path: &str, sha256: &str) -> Result<(), String> {
    use tauri::Manager;
    let handle = app.state::<InstallerHandle<tauri::Wry>>();
    handle
        .0
        .run_mobile_plugin::<serde_json::Value>(
            "markVerified",
            serde_json::json!({ "path": path, "sha256": sha256 }),
        )
        .map(|_| ())
        .map_err(|e| e.to_string())
}

/// There is no installer plugin outside Android.
#[cfg(not(target_os = "android"))]
fn mark_verified(_app: &tauri::AppHandle, _path: &str, _sha256: &str) -> Result<(), String> {
    Ok(())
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

/// Checks the downloaded APK at `path`: it must be a `.apk` directly inside the app's `updates`
/// cache folder and match `signature` (base64 `.sig`) under the public key in the updater config.
/// Then it tells the Kotlin installer the file is verified; off Android that step does nothing.
/// `Err` holds a message. The file is read on a blocking thread, not on the async runtime.
#[tauri::command]
pub async fn verify_update(
    app: tauri::AppHandle,
    path: String,
    signature: String,
) -> Result<(), String> {
    use tauri::Manager;
    let cache = app.path().app_cache_dir().map_err(|e| e.to_string())?;
    let pubkey = app
        .config()
        .plugins
        .0
        .get("updater")
        .and_then(|updater| updater.get("pubkey"))
        .and_then(|key| key.as_str())
        .ok_or("No updater public key")?
        .to_string();
    // Reading and checking the whole APK is blocking work, so it stays off the async runtime.
    tauri::async_runtime::spawn_blocking(move || {
        let sha256 = verify_file(&cache, Path::new(&path), &pubkey, &signature)?;
        mark_verified(&app, &path, &sha256)
    })
    .await
    .map_err(|e| e.to_string())?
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
        let inside = updates.join("KanaType.apk");
        let outside = cache.join("KanaType.apk");
        std::fs::write(&inside, b"x").unwrap();
        std::fs::write(&outside, b"x").unwrap();
        assert!(in_updates_dir(&cache, &inside));
        assert!(!in_updates_dir(&cache, &outside));
        assert!(!in_updates_dir(&cache, &updates.join("../KanaType.apk")));
        std::fs::remove_dir_all(cache).unwrap();
    }

    #[test]
    fn sha256_is_lowercase_hex() {
        assert_eq!(
            sha256_hex(b"abc"),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn verify_file_returns_the_hash_of_what_it_verified_and_refuses_the_rest() {
        let cache = std::env::temp_dir().join("kanatype-verify-test");
        let updates = cache.join("updates");
        std::fs::create_dir_all(&updates).unwrap();
        let good = updates.join("good.apk");
        let tampered = updates.join("tampered.apk");
        let outside = cache.join("outside.apk");
        std::fs::write(&good, b"kanatype test apk").unwrap();
        std::fs::write(&tampered, b"kanatype test apk!").unwrap();
        std::fs::write(&outside, b"kanatype test apk").unwrap();

        // Called from a plain thread, as `spawn_blocking` does: it needs no async runtime.
        let (cache2, good2) = (cache.clone(), good.clone());
        let hash = std::thread::spawn(move || verify_file(&cache2, &good2, TEST_PUBKEY, TEST_SIG))
            .join()
            .unwrap();
        assert_eq!(hash, Ok(sha256_hex(b"kanatype test apk")));

        assert!(verify_file(&cache, &tampered, TEST_PUBKEY, TEST_SIG).is_err());
        assert_eq!(
            verify_file(&cache, &outside, TEST_PUBKEY, TEST_SIG),
            Err("Not a downloaded update".to_string())
        );
        std::fs::remove_dir_all(cache).unwrap();
    }
}
