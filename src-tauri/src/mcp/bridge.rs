//! The app's side of the connection: a local socket the helper connects to, open only while the
//! user has switched AI assistants on. No network port is ever opened.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::Duration;

use interprocess::local_socket::{
    tokio::{prelude::*, Listener, Stream},
    ListenerOptions,
};
use serde_json::{json, Value};
use tokio::sync::{oneshot, Semaphore};

use super::wire::{self, Handler, Token, WireError};
use super::{endpoint, paths};

/// At most this many requests are handled at once; more wait for a free place.
const MAX_CONNECTIONS: usize = 8;

/// The requests the page (the webview) answers: it owns the card and text libraries.
pub const WEBVIEW_METHODS: [&str; 10] = [
    "list_folders",
    "list_cards",
    "add_cards",
    "update_card",
    "delete_cards",
    "list_texts",
    "get_text",
    "add_text",
    "update_text",
    "delete_texts",
];

/// Long enough for the learner to answer a confirmation. The page gives up first, at 55 s, with a
/// "timeout" answer the assistant can read; most assistants stop waiting for a tool at 60 s.
pub const WEBVIEW_WAIT: Duration = Duration::from_secs(60);

/// The page's answer to a request: the result it produced, or the error it reports.
type Outcome = Result<Value, WireError>;

/// Requests sent to the page that have not been answered yet.
#[derive(Default)]
pub struct Pending {
    next: AtomicU64,
    waiting: Mutex<HashMap<u64, oneshot::Sender<Outcome>>>,
}

impl Pending {
    /// Starts waiting for an answer: returns a new request id (1, 2, 3 ...) and the receiver that
    /// gets the page's outcome once `resolve` is called with that id.
    pub fn register(&self) -> (u64, oneshot::Receiver<Outcome>) {
        let id = self.next.fetch_add(1, Ordering::SeqCst) + 1;
        let (sender, receiver) = oneshot::channel();
        self.waiting
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .insert(id, sender);
        (id, receiver)
    }
    /// False when nobody is waiting for that id any more (it timed out, or was never sent).
    pub fn resolve(&self, id: u64, outcome: Outcome) -> bool {
        let sender = self
            .waiting
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&id);
        sender.is_some_and(|sender| sender.send(outcome).is_ok())
    }
    /// Stops waiting for `id` (it timed out or could not be sent). Does nothing for an unknown id.
    pub fn forget(&self, id: u64) {
        self.waiting
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .remove(&id);
    }
    /// Stops waiting for every request. Their receivers then report a closed channel, which
    /// `Dispatcher` answers with a "failed" error.
    pub fn clear(&self) {
        self.waiting
            .lock()
            .unwrap_or_else(|e| e.into_inner())
            .clear();
    }
}

/// What the app does for each request: answers `ping` itself and hands the card requests to the
/// page. `emit` delivers a request to the page (a Tauri event in the app, a stand-in in tests).
pub struct Dispatcher<E> {
    pub version: &'static str,
    pub pending: Arc<Pending>,
    /// Set by the page once it listens for requests.
    pub ready: Arc<AtomicBool>,
    pub emit: E,
    pub wait: Duration,
}

impl<E> Handler for Dispatcher<E>
where
    E: Fn(Value) -> Result<(), String> + Send + Sync,
{
    /// Answers `ping` itself with the app name and version. Any other method must be one of
    /// `WEBVIEW_METHODS` and the page must be ready; it is then sent to the page and waits up to
    /// `wait` for the answer. Errors: "unknown_method", "not_ready", "failed" (could not be sent,
    /// or the app closed first) and "timeout"; otherwise the page's own result or error.
    async fn handle(&self, method: &str, params: Value) -> Result<Value, WireError> {
        if method == "ping" {
            return Ok(json!({ "app": "KanaType", "version": self.version }));
        }
        if !WEBVIEW_METHODS.contains(&method) {
            return Err(WireError::new(
                "unknown_method",
                "KanaType does not know that request.",
            ));
        }
        if !self.ready.load(Ordering::SeqCst) {
            return Err(WireError::new(
                "not_ready",
                "KanaType is open but not ready yet. Try again in a moment.",
            ));
        }
        let (id, answer) = self.pending.register();
        if (self.emit)(json!({ "id": id, "method": method, "params": params })).is_err() {
            self.pending.forget(id);
            return Err(WireError::new(
                "failed",
                "KanaType could not pass on the request.",
            ));
        }
        match tokio::time::timeout(self.wait, answer).await {
            Ok(Ok(outcome)) => outcome,
            Ok(Err(_)) => Err(WireError::new(
                "failed",
                "KanaType closed before it could answer.",
            )),
            Err(_) => {
                self.pending.forget(id);
                Err(WireError::new(
                    "timeout",
                    "KanaType did not answer in time.",
                ))
            }
        }
    }
}

/// How long switching on waits to hear whether the socket could be bound. Binding takes
/// microseconds; this only guards against a task that never starts.
const BIND_WAIT: Duration = Duration::from_secs(2);

/// Binds the local socket `endpoint`, closed to every other user (endpoint.rs). It fails when
/// something else already holds the name, which is also what a program squatting on it looks like.
/// Must run inside the tokio runtime.
pub fn bind(endpoint: &str) -> std::io::Result<Listener> {
    endpoint::prepare(endpoint)?;
    let options = ListenerOptions::new().name(endpoint::name_of(endpoint)?);
    endpoint::secure(options)?.create_tokio()
}

/// Binds `name` and accepts connections on it until the task is aborted.
#[cfg(test)]
pub async fn run_listener<H>(
    name: String,
    token: Arc<Token>,
    handler: Arc<H>,
) -> std::io::Result<()>
where
    H: Handler + Send + Sync + 'static,
{
    serve(bind(&name)?, token, handler).await
}

/// Accepts connections on `listener` until the task is aborted. Dropping the listener closes the
/// socket, so a switched-off integration leaves nothing listening.
pub async fn serve<H>(listener: Listener, token: Arc<Token>, handler: Arc<H>) -> std::io::Result<()>
where
    H: Handler + Send + Sync + 'static,
{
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
    pending: Arc<Pending>,
    ready: Arc<AtomicBool>,
}

impl Default for McpHandle {
    /// A handle that is off: an empty token (nothing is accepted), no listener, page not ready.
    fn default() -> Self {
        McpHandle {
            token: Arc::new(Token::new(String::new())),
            task: Mutex::new(None),
            pending: Arc::new(Pending::default()),
            ready: Arc::new(AtomicBool::new(false)),
        }
    }
}

/// Deletes the token file, if there is one. With no file the helper answers "AI assistants are
/// off" without opening any socket, so nothing can be handed a token while the feature is off or
/// the app is closed.
fn remove_token_file(path: &std::path::Path) {
    let _ = std::fs::remove_file(path);
}

/// Writes `token` to the token file in the app data folder. Errs when that folder is not known
/// or the file cannot be written.
fn write_token_file(token: &str) -> Result<(), String> {
    let path = paths::token_path().ok_or("The app data folder is not known.")?;
    write_token_file_at(&path, token)
}

/// Writes `token` to `path`, creating its folder first and replacing any content. On Unix a new
/// file is created with mode 0600 (an existing file keeps its mode); elsewhere no mode is set.
/// Errs with the I/O error's text.
fn write_token_file_at(path: &std::path::Path, token: &str) -> Result<(), String> {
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
            .open(path)
            .map_err(|e| e.to_string())?;
        file.write_all(token.as_bytes()).map_err(|e| e.to_string())
    }
    #[cfg(not(unix))]
    std::fs::write(path, token).map_err(|e| e.to_string())
}

impl McpHandle {
    /// Forgets the token: nothing is accepted, and the file the helper reads is deleted.
    fn forget_token(&self) {
        self.token.replace(String::new());
        if let Some(path) = paths::token_path() {
            remove_token_file(&path);
        }
    }

    /// Called when the app quits, so a closed app leaves no token behind.
    pub fn shutdown(&self) {
        self.forget_token();
    }

    /// Starts or stops listening. Switching on makes a new token, and fails (leaving everything
    /// off) when the socket cannot be bound.
    pub fn set_enabled(&self, app: tauri::AppHandle, enabled: bool) -> Result<(), String> {
        let mut task = self.task.lock().unwrap_or_else(|e| e.into_inner());
        if let Some(running) = task.take() {
            running.abort();
        }
        // Whatever was still waiting for the page gets an answer instead of hanging.
        self.pending.clear();
        if !enabled {
            self.ready.store(false, Ordering::SeqCst);
            self.forget_token();
            // The guide is only for setting an assistant up, and only while this is on.
            if let Some(path) = paths::guide_path() {
                let _ = std::fs::remove_file(path);
            }
            return Ok(());
        }
        let endpoint = paths::endpoint()
            .ok_or("AI assistants cannot listen: the app data folder is not known.")?;
        // A new token each time the integration is switched on (and each time the app starts with
        // it on), so a copy of an old token stops working.
        let value = wire::new_token();
        write_token_file(&value)?;
        self.token.replace(value);
        let token = self.token.clone();
        let handler = Arc::new(Dispatcher {
            version: env!("CARGO_PKG_VERSION"),
            pending: self.pending.clone(),
            ready: self.ready.clone(),
            emit: move |payload: Value| {
                use tauri::Emitter;
                app.emit("mcp-request", payload).map_err(|e| e.to_string())
            },
            wait: WEBVIEW_WAIT,
        });
        // The socket is bound inside the task (it needs the runtime); the result comes back here
        // so a failure reaches the page instead of only stderr.
        let (bound, heard) = std::sync::mpsc::sync_channel::<Result<(), String>>(1);
        *task = Some(tauri::async_runtime::spawn(async move {
            match bind(&endpoint) {
                Ok(listener) => {
                    let _ = bound.send(Ok(()));
                    if let Err(error) = serve(listener, token, handler).await {
                        eprintln!("AI assistants: stopped listening: {error}");
                    }
                }
                Err(error) => {
                    let _ = bound.send(Err(error.to_string()));
                }
            }
        }));
        let failure = match heard.recv_timeout(BIND_WAIT) {
            Ok(Ok(())) => return Ok(()),
            Ok(Err(reason)) => reason,
            Err(_) => "the connection did not start in time".to_string(),
        };
        if let Some(running) = task.take() {
            running.abort();
        }
        self.ready.store(false, Ordering::SeqCst);
        self.forget_token();
        Err(format!("AI assistants cannot listen: {failure}"))
    }
}

/// Switches the local socket on or off; `invoke`d by the page (`setMcpEnabled`). On: makes a new
/// token, writes it to the token file and binds the socket. If that fails it returns the reason
/// as `Err` and everything stays off. Off: stops listening and deletes the token and guide files.
/// Not async: it blocks the caller for up to 2 s while the socket is being bound.
#[tauri::command]
pub fn mcp_set_enabled(
    app: tauri::AppHandle,
    state: tauri::State<McpHandle>,
    enabled: bool,
) -> Result<(), String> {
    state.set_enabled(app, enabled)
}

/// The most the guide may hold. It is a page of text, not a place to store things.
const GUIDE_MAX_BYTES: usize = 64 * 1024;

/// Writes `text` to `path`, creating its folder and replacing any content. Errs when `text` is
/// longer than 64 KiB (counted in bytes) or the file cannot be written.
fn write_guide_file(path: &std::path::Path, text: &str) -> Result<(), String> {
    if text.len() > GUIDE_MAX_BYTES {
        return Err("The guide is too long.".into());
    }
    if let Some(dir) = path.parent() {
        std::fs::create_dir_all(dir).map_err(|e| e.to_string())?;
    }
    std::fs::write(path, text).map_err(|e| e.to_string())
}

/// Writes the guide an assistant is told to read, and returns where it is. Only while AI
/// assistants are switched on, and always to the same file in the app's data folder.
#[tauri::command]
pub fn mcp_write_guide(state: tauri::State<McpHandle>, text: String) -> Result<String, String> {
    let on = state
        .task
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .is_some();
    if !on {
        return Err("AI assistants are switched off.".into());
    }
    let path = paths::guide_path().ok_or("The app data folder is not known.")?;
    write_guide_file(&path, &text)?;
    Ok(path.to_string_lossy().into_owned())
}

/// The page tells the app whether it is listening for requests.
#[tauri::command]
pub fn mcp_ready(state: tauri::State<McpHandle>, ready: bool) {
    state.ready.store(ready, Ordering::SeqCst);
}

/// The page's answer to a request it was sent.
#[tauri::command]
pub fn mcp_reply(
    state: tauri::State<McpHandle>,
    id: u64,
    ok: bool,
    result: Option<Value>,
    code: Option<String>,
    message: Option<String>,
) -> bool {
    let outcome = if ok {
        Ok(result.unwrap_or(Value::Null))
    } else {
        Err(WireError {
            code: code.unwrap_or_else(|| "failed".into()),
            message: message.unwrap_or_default(),
        })
    };
    state.pending.resolve(id, outcome)
}

/// A confirmation is waiting: bring the window forward so the learner sees it.
#[tauri::command]
pub fn mcp_attention(window: tauri::WebviewWindow) {
    let _ = window.unminimize();
    let _ = window.show();
    let _ = window.set_focus();
}

/// The program an assistant starts as the helper: the AppImage file itself when running from one
/// (its mount folder changes with every run), otherwise this executable. Windows' `\\?\` prefix is
/// dropped, because assistants' configuration files do not expect it.
fn program_path(
    appimage: Option<std::ffi::OsString>,
    exe: Option<std::path::PathBuf>,
) -> Option<String> {
    let path = appimage
        .filter(|value| !value.is_empty())
        .map(std::path::PathBuf::from)
        .or(exe)?;
    let text = path.to_string_lossy().into_owned();
    Some(
        text.strip_prefix(r"\\?\")
            .map(str::to_string)
            .unwrap_or(text),
    )
}

/// Returns the program an assistant should start as the helper (see `program_path`), or `None`
/// when the path of the running program cannot be read. `invoke`d by the page
/// (`mcpProgramPath`). It does not touch the socket or the token.
#[tauri::command]
pub fn mcp_info() -> Option<String> {
    program_path(std::env::var_os("APPIMAGE"), std::env::current_exe().ok())
}

#[cfg(test)]
mod tests {
    use super::super::client;
    use super::*;

    #[test]
    fn the_guide_is_written_whole_and_refused_when_huge() {
        let dir = std::env::temp_dir().join(format!("kanatype-guide-{}", std::process::id()));
        let path = dir.join("kanatype-assistants.md");
        write_guide_file(&path, "# one").unwrap();
        write_guide_file(&path, "# two").unwrap();
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "# two");
        let huge = "x".repeat(GUIDE_MAX_BYTES + 1);
        assert!(write_guide_file(&path, &huge).is_err());
        assert_eq!(std::fs::read_to_string(&path).unwrap(), "# two");
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn the_token_file_is_deleted_and_a_missing_one_is_fine() {
        let dir = std::env::temp_dir().join(format!("kanatype-token-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("mcp-token");
        write_token_file_at(&path, "t0ken").unwrap();
        assert!(path.exists());
        remove_token_file(&path);
        assert!(!path.exists());
        // Already gone: nothing happens, nothing panics.
        remove_token_file(&path);
        let _ = std::fs::remove_dir_all(dir);
    }

    /// Something else holding the name (another instance, or a program squatting on it) must be
    /// reported, not swallowed: switching on turns this into an error the learner can read.
    #[tokio::test]
    async fn binding_a_name_that_is_taken_fails() {
        let name = endpoint::unique_endpoint("taken");
        let first = bind(&name).expect("the first bind works");
        let second = bind(&name);
        assert!(
            second.is_err(),
            "a second listener on the same name must fail"
        );
        drop(first);
    }

    #[tokio::test]
    async fn the_helper_reaches_the_app_over_a_real_local_socket() {
        let name = endpoint::unique_endpoint("helper");
        let token = Arc::new(Token::new("t0ken".into()));
        let handler = Arc::new(Dispatcher {
            version: "9.9.9",
            pending: Arc::new(Pending::default()),
            ready: Arc::new(AtomicBool::new(false)),
            emit: |_: Value| Ok(()),
            wait: Duration::from_secs(1),
        });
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

    #[allow(clippy::type_complexity)]
    /// A dispatcher whose "page" answers each request with `reply`, like the real page would.
    fn with_page(
        reply: impl Fn(u64, &Value) -> Option<Outcome> + Send + Sync + 'static,
        wait: Duration,
        ready: bool,
    ) -> (
        Arc<Pending>,
        Dispatcher<impl Fn(Value) -> Result<(), String> + Send + Sync>,
    ) {
        let pending = Arc::new(Pending::default());
        let to_page = pending.clone();
        let reply = Arc::new(reply);
        let dispatcher = Dispatcher {
            version: "1.0.0",
            pending: pending.clone(),
            ready: Arc::new(AtomicBool::new(ready)),
            emit: move |payload: Value| {
                let id = payload["id"].as_u64().unwrap();
                let (pending, reply) = (to_page.clone(), reply.clone());
                tokio::spawn(async move {
                    if let Some(outcome) = reply(id, &payload) {
                        pending.resolve(id, outcome);
                    }
                });
                Ok(())
            },
            wait,
        };
        (pending, dispatcher)
    }

    #[tokio::test]
    async fn card_requests_go_to_the_page_and_its_answer_comes_back() {
        let (_, dispatcher) = with_page(
            |_, payload| {
                Some(Ok(
                    json!({ "echo": payload["method"], "params": payload["params"] }),
                ))
            },
            Duration::from_secs(2),
            true,
        );
        let answer = dispatcher
            .handle("list_cards", json!({"folder": "Food"}))
            .await
            .unwrap();
        assert_eq!(
            answer,
            json!({"echo": "list_cards", "params": {"folder": "Food"}})
        );
        // `ping` never needs the page.
        assert_eq!(
            dispatcher.handle("ping", Value::Null).await.unwrap()["version"],
            "1.0.0"
        );
    }

    #[tokio::test]
    async fn the_pages_refusals_reach_the_assistant_unchanged() {
        let (_, dispatcher) = with_page(
            |_, _| Some(Err(WireError::new("denied", "The user declined."))),
            Duration::from_secs(2),
            true,
        );
        let error = dispatcher
            .handle("delete_cards", json!({"ids": ["a"]}))
            .await
            .unwrap_err();
        assert_eq!(
            (error.code.as_str(), error.message.as_str()),
            ("denied", "The user declined.")
        );
    }

    #[tokio::test]
    async fn only_known_methods_are_passed_on_and_only_when_the_page_listens() {
        let (pending, dispatcher) =
            with_page(|_, _| Some(Ok(Value::Null)), Duration::from_secs(1), false);
        let error = dispatcher
            .handle("list_cards", Value::Null)
            .await
            .unwrap_err();
        assert_eq!(error.code, "not_ready");
        for method in [
            "eval",
            "list_memory",
            "get_results",
            "exec_script",
            "add_cards_x",
        ] {
            let error = dispatcher.handle(method, Value::Null).await.unwrap_err();
            assert_eq!(error.code, "unknown_method", "{method}");
        }
        // Nothing was queued for the page by any of those.
        assert!(pending.waiting.lock().unwrap().is_empty());
    }

    #[tokio::test]
    async fn a_silent_page_times_out_and_a_late_answer_is_ignored() {
        let (pending, dispatcher) = with_page(|_, _| None, Duration::from_millis(100), true);
        let error = dispatcher.handle("add_cards", json!({})).await.unwrap_err();
        assert_eq!(error.code, "timeout");
        assert!(pending.waiting.lock().unwrap().is_empty());
        assert!(
            !pending.resolve(1, Ok(Value::Null)),
            "nobody is waiting for it any more"
        );
    }

    #[tokio::test]
    async fn a_failed_delivery_and_a_closed_app_are_reported() {
        let pending = Arc::new(Pending::default());
        let broken = Dispatcher {
            version: "1.0.0",
            pending: pending.clone(),
            ready: Arc::new(AtomicBool::new(true)),
            emit: |_: Value| Err("window gone".to_string()),
            wait: Duration::from_secs(1),
        };
        assert_eq!(
            broken
                .handle("list_cards", Value::Null)
                .await
                .unwrap_err()
                .code,
            "failed"
        );
        assert!(pending.waiting.lock().unwrap().is_empty());

        // Switching off while a request waits answers it at once.
        let (pending, dispatcher) = with_page(|_, _| None, Duration::from_secs(5), true);
        let waiting =
            tokio::spawn(async move { dispatcher.handle("list_cards", Value::Null).await });
        tokio::time::sleep(Duration::from_millis(50)).await;
        pending.clear();
        assert_eq!(waiting.await.unwrap().unwrap_err().code, "failed");
    }

    #[test]
    fn the_helper_program_is_the_appimage_when_there_is_one() {
        use std::path::PathBuf;
        let exe = Some(PathBuf::from("/tmp/.mount_x/usr/bin/kanatype"));
        assert_eq!(
            program_path(Some("/home/me/KanaType.AppImage".into()), exe.clone()).as_deref(),
            Some("/home/me/KanaType.AppImage")
        );
        assert_eq!(
            program_path(Some("".into()), exe.clone()).as_deref(),
            Some("/tmp/.mount_x/usr/bin/kanatype")
        );
        assert_eq!(
            program_path(None, exe).as_deref(),
            Some("/tmp/.mount_x/usr/bin/kanatype")
        );
        assert_eq!(program_path(None, None), None);
        assert_eq!(
            program_path(
                None,
                Some(PathBuf::from(r"\\?\C:\Apps\KanaType\kanatype.exe"))
            )
            .as_deref(),
            Some(r"C:\Apps\KanaType\kanatype.exe")
        );
    }
}
