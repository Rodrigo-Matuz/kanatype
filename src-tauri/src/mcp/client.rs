//! The helper's side: one request to the running app, one answer back.

use std::time::Duration;

use interprocess::local_socket::tokio::{prelude::*, Stream};
use serde_json::{json, Value};
use tokio::io::{AsyncWriteExt, BufReader};

use super::wire::{self, LineError, Response, WireError};
use super::{endpoint, paths};

/// Why `call` or `call_on` did not return a result.
#[derive(Debug)]
pub enum CallError {
    /// KanaType is closed, or AI assistants is switched off in its settings: there is nothing to
    /// connect to.
    Unavailable,
    /// The app answered with an error (not allowed, not found, the user said no, and so on).
    Rejected(WireError),
    /// The answer was missing, too large or not understood.
    Broken(String),
}

/// Calls `method` on the running app with the token from the token file.
pub async fn call(method: &str, params: Value, wait: Duration) -> Result<Value, CallError> {
    let token = paths::token_path()
        .and_then(|path| std::fs::read_to_string(path).ok())
        .map(|text| text.trim().to_string())
        .filter(|text| !text.is_empty())
        .ok_or(CallError::Unavailable)?;
    let endpoint = paths::endpoint().ok_or(CallError::Unavailable)?;
    call_on(&endpoint, &token, method, params, wait).await
}

/// Connects to the local socket `name`, checks that its server runs as this user, and only then
/// sends one request line carrying `token` (id 1) and reads one answer line (at most 4 MiB).
/// `wait` limits only the wait for the answer. Connecting or the user check failing gives
/// `Unavailable`, and in that case the token is never sent.
pub async fn call_on(
    name: &str,
    token: &str,
    method: &str,
    params: Value,
    wait: Duration,
) -> Result<Value, CallError> {
    let name = endpoint::name_of(name).map_err(|_| CallError::Unavailable)?;
    let stream = Stream::connect(name)
        .await
        .map_err(|_| CallError::Unavailable)?;
    // Whoever answered on the name must be KanaType running as this user. The token is only written
    // after that: a program that merely took the name first never sees it, and its answers are
    // never read.
    endpoint::verify_server(&stream).map_err(|_| CallError::Unavailable)?;
    let (reader, mut writer) = tokio::io::split(stream);
    let mut line = serde_json::to_vec(&json!({
        "v": wire::PROTOCOL_VERSION, "token": token, "id": 1, "method": method, "params": params
    }))
    .map_err(|e| CallError::Broken(e.to_string()))?;
    line.push(b'\n');
    writer
        .write_all(&line)
        .await
        .map_err(|e| CallError::Broken(e.to_string()))?;
    writer
        .flush()
        .await
        .map_err(|e| CallError::Broken(e.to_string()))?;

    let mut reader = BufReader::new(reader);
    let answer = tokio::time::timeout(wait, wire::read_line(&mut reader, wire::MAX_RESPONSE_BYTES))
        .await
        .map_err(|_| CallError::Broken("KanaType did not answer in time.".into()))?
        .map_err(|error| match error {
            LineError::TooLarge => CallError::Broken("The answer was too large.".into()),
            LineError::Closed => CallError::Broken("KanaType closed the connection.".into()),
            LineError::Io(e) => CallError::Broken(e.to_string()),
        })?;
    let response: Response = serde_json::from_slice(&answer)
        .map_err(|_| CallError::Broken("Unreadable answer.".into()))?;
    match (response.ok, response.result, response.error) {
        (true, Some(result), _) => Ok(result),
        (_, _, Some(error)) => Err(CallError::Rejected(error)),
        _ => Err(CallError::Broken("Unreadable answer.".into())),
    }
}
