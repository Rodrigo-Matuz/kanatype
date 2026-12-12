//! The app's side of the connection: a local socket the helper connects to, open only while the
//! user has switched AI assistants on. No network port is ever opened.

use std::sync::{Arc, Mutex};

use interprocess::local_socket::{
    tokio::{prelude::*, Stream},
    GenericNamespaced, ListenerOptions,
};
use serde_json::{json, Value};
use tokio::sync::Semaphore;

use super::paths;
use super::wire::{self, Handler, Token, WireError};

/// At most this many requests are handled at once; more wait for a free place.
const MAX_CONNECTIONS: usize = 8;

/// What the app does for each request. For now only `ping`; the card tools arrive with the
/// webview bridge.
pub struct AppHandler {
    pub version: &'static str,
}

impl Handler for AppHandler {
    async fn handle(&self, method: &str, _params: Value) -> Result<Value, WireError> {
        match method {
            "ping" => Ok(json!({ "app": "KanaType", "version": self.version })),
            _ => Err(WireError::new(
                "unknown_method",
                "KanaType does not know that request.",
            )),
        }
    }
}

/// Accepts connections on `name` until the task is aborted. Dropping the listener closes the
/// socket, so a switched-off integration leaves nothing listening.
pub async fn run_listener<H>(
    name: String,
    token: Arc<Token>,
    handler: Arc<H>,
) -> std::io::Result<()>
where
    H: Handler + Send + Sync + 'static,
{
    let listener = ListenerOptions::new()
        .name(name.to_ns_name::<GenericNamespaced>()?)
        .create_tokio()?;
    let places = Arc::new(Semaphore::new(MAX_CONNECTIONS));
    loop {
        let stream: Stream = listener.accept().await?;
        let Ok(place) = places.clone().acquire_owned().await else {
            continue;
        };
        let (token, handler) = (token.clone(), handler.clone());
        tokio::spawn(async move {
            wire::serve_connection(stream, &token, &*handler, wire::READ_TIMEOUT).await;
            drop(place);
        });
    }
}

/// The running listener and the token it accepts. Managed by Tauri; the settings page switches it
/// on and off.
pub struct McpHandle {
    token: Arc<Token>,
    task: Mutex<Option<tauri::async_runtime::JoinHandle<()>>>,
}

impl Default for McpHandle {
    fn default() -> Self {
        McpHandle {
            token: Arc::new(Token::new(String::new())),
            task: Mutex::new(None),
        }
    }
}

fn write_token_file(token: &str) -> Result<(), String> {
    let path = paths::token_path().ok_or("The app data folder is not known.")?;
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    #[cfg(unix)]
    {
        use std::io::Write;
        use std::os::unix::fs::OpenOptionsExt;
        let mut file = std::fs::OpenOptions::new()
            .write(true)
            .create(true)
            .truncate(true)
            .mode(0o600)
            .open(&path)
            .map_err(|e| e.to_string())?;
        file.write_all(token.as_bytes()).map_err(|e| e.to_string())
    }
    #[cfg(not(unix))]
    std::fs::write(&path, token).map_err(|e| e.to_string())
}

impl McpHandle {
    /// Starts or stops listening. Switching on makes a token if there is none yet.
    pub fn set_enabled(&self, enabled: bool) -> Result<(), String> {
        let mut task = self.task.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(running) = task.take() {
            running.abort();
        }
        if !enabled {
            return Ok(());
        }
        let existing = paths::token_path()
            .and_then(|path| std::fs::read_to_string(path).ok())
            .map(|text| text.trim().to_string())
            .filter(|text| text.len() == 64);
        let value = match existing {
            Some(value) => value,
            None => {
                let fresh = wire::new_token();
                write_token_file(&fresh)?;
                fresh
            }
        };
        self.token.replace(value);
        let (token, handler) = (
            self.token.clone(),
            Arc::new(AppHandler {
                version: env!("CARGO_PKG_VERSION"),
            }),
        );
        *task = Some(tauri::async_runtime::spawn(async move {
            if let Err(error) = run_listener(paths::socket_name(), token, handler).await {
                eprintln!("AI assistants: cannot listen: {error}");
            }
        }));
        Ok(())
    }

    /// A new token: every assistant connection made with the old one stops working at once.
    pub fn revoke(&self) -> Result<(), String> {
        let fresh = wire::new_token();
        write_token_file(&fresh)?;
        self.token.replace(fresh);
        Ok(())
    }
}

#[tauri::command]
pub fn mcp_set_enabled(state: tauri::State<McpHandle>, enabled: bool) -> Result<(), String> {
    state.set_enabled(enabled)
}

#[tauri::command]
pub fn mcp_revoke(state: tauri::State<McpHandle>) -> Result<(), String> {
    state.revoke()
}

#[cfg(test)]
mod tests {
    use super::super::client;
    use super::*;

    #[tokio::test]
    async fn the_helper_reaches_the_app_over_a_real_local_socket() {
        let name = format!("kanatype-mcp-test-{}", std::process::id());
        let token = Arc::new(Token::new("t0ken".into()));
        let handler = Arc::new(AppHandler { version: "9.9.9" });
        let server = tokio::spawn(run_listener(name.clone(), token.clone(), handler));
        // Wait for the socket to exist.
        let mut tries = 0;
        let reply = loop {
            match client::call_on(
                &name,
                "t0ken",
                "ping",
                json!({}),
                std::time::Duration::from_secs(5),
            )
            .await
            {
                Err(client::CallError::Unavailable) if tries < 50 => {
                    tries += 1;
                    tokio::time::sleep(std::time::Duration::from_millis(50)).await;
                }
                other => break other,
            }
        };
        assert_eq!(
            reply.unwrap(),
            json!({"app": "KanaType", "version": "9.9.9"})
        );

        let wrong = client::call_on(
            &name,
            "nope",
            "ping",
            json!({}),
            std::time::Duration::from_secs(5),
        )
        .await;
        assert!(matches!(wrong, Err(client::CallError::Rejected(e)) if e.code == "unauthorized"));
        token.replace("rotated".into());
        let old = client::call_on(
            &name,
            "t0ken",
            "ping",
            json!({}),
            std::time::Duration::from_secs(5),
        )
        .await;
        assert!(matches!(old, Err(client::CallError::Rejected(e)) if e.code == "unauthorized"));

        // Stopping the listener leaves nothing to connect to.
        server.abort();
        let _ = server.await;
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
        let gone = client::call_on(
            &name,
            "rotated",
            "ping",
            json!({}),
            std::time::Duration::from_secs(2),
        )
        .await;
        assert!(matches!(gone, Err(client::CallError::Unavailable)));
    }
}
