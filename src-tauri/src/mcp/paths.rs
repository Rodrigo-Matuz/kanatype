//! Where the helper and the app meet: the token file and the socket name. Both sides call these
//! same functions, so they can never disagree.

use std::path::PathBuf;

/// The app's data folder (the one the Tauri app uses: `%APPDATA%\me.matuz.kanatype` on Windows,
/// `~/.local/share/me.matuz.kanatype` on Linux). The helper runs without Tauri, so it works the
/// folder out itself.
pub fn data_dir() -> Option<PathBuf> {
    #[cfg(windows)]
    let root = std::env::var_os("APPDATA").map(PathBuf::from);
    #[cfg(not(windows))]
    let root = std::env::var_os("XDG_DATA_HOME")
        .filter(|value| !value.is_empty())
        .map(PathBuf::from)
        .or_else(|| std::env::var_os("HOME").map(|home| PathBuf::from(home).join(".local/share")));
    root.map(|root| root.join("me.matuz.kanatype"))
}

/// The file the app writes the token to while AI assistants are switched on, and the helper
/// reads it from (`mcp-token` in the data folder). `None` when the data folder cannot be
/// worked out.
pub fn token_path() -> Option<PathBuf> {
    data_dir().map(|dir| dir.join("mcp-token"))
}

/// The short guide an assistant is asked to read to connect itself. It holds no secret.
pub fn guide_path() -> Option<PathBuf> {
    data_dir().map(|dir| dir.join("kanatype-assistants.md"))
}

/// Where the app listens and the helper connects, as text (see endpoint.rs): a socket file in a
/// folder only the user can enter on Unix, a named pipe on Windows. `None` when the folder for it
/// cannot be worked out.
pub fn endpoint() -> Option<String> {
    #[cfg(unix)]
    return socket_dir().map(|dir| dir.join("mcp.sock").to_string_lossy().into_owned());
    #[cfg(windows)]
    return Some(socket_name());
}

/// The folder of the socket file: the user's runtime folder (`/run/user/<uid>`, which only that
/// user can enter) when there is one, otherwise the app's data folder. The app makes sure it is
/// closed to everyone else (mode 0700) before it listens there.
#[cfg(unix)]
fn socket_dir() -> Option<PathBuf> {
    std::env::var_os("XDG_RUNTIME_DIR")
        .filter(|value| !value.is_empty())
        .map(|runtime| PathBuf::from(runtime).join("kanatype"))
        .or_else(data_dir)
}

/// The named pipe's name on Windows. It carries the user's name, so two people on one computer do
/// not collide; the pipe itself is limited to the user (endpoint.rs), and the token still has to
/// match.
#[cfg(windows)]
pub fn socket_name() -> String {
    let user = std::env::var("USERNAME")
        .or_else(|_| std::env::var("USER"))
        .unwrap_or_default();
    let clean: String = user
        .chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .take(32)
        .collect();
    format!(
        "kanatype-mcp-{}",
        if clean.is_empty() { "user" } else { &clean }
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn the_socket_name_is_plain_and_bounded() {
        let name = socket_name();
        assert!(name.starts_with("kanatype-mcp-"));
        assert!(name.len() <= "kanatype-mcp-".len() + 32);
        assert!(name
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'-' || b == b'_'));
    }

    #[test]
    fn the_guide_sits_beside_the_token_and_is_not_the_token() {
        if let (Some(guide), Some(token)) = (guide_path(), token_path()) {
            assert_eq!(guide.parent(), token.parent());
            assert_ne!(guide, token);
            assert!(guide.to_string_lossy().ends_with("kanatype-assistants.md"));
        }
    }

    #[test]
    fn the_token_lives_in_the_app_data_folder() {
        if let Some(path) = token_path() {
            assert!(
                path.ends_with("me.matuz.kanatype/mcp-token")
                    || path.ends_with("me.matuz.kanatype\\mcp-token")
            );
        }
    }
}
