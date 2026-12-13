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

pub fn token_path() -> Option<PathBuf> {
    data_dir().map(|dir| dir.join("mcp-token"))
}

/// The short guide an assistant is asked to read to connect itself. It holds no secret.
pub fn guide_path() -> Option<PathBuf> {
    data_dir().map(|dir| dir.join("kanatype-assistants.md"))
}

/// The local socket's name: a Windows named pipe, or an abstract Unix socket on Linux. It carries
/// the user's name, so two people on one computer do not collide. The token, not the name, is
/// what keeps other programs out.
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
