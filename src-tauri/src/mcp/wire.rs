//! The messages between the helper (`kanatype --mcp`) and the running app, and the rules every
//! request must pass before the app acts on it. Pure and tested: no sockets, no windows.
//!
//! One request and one response per connection, each a single line of JSON. Every request
//! carries the token, so there is no session to hijack and revoking the token takes effect at
//! once.

use std::future::Future;
use std::sync::RwLock;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::Value;
use subtle::ConstantTimeEq;
use tokio::io::{AsyncBufRead, AsyncBufReadExt, AsyncRead, AsyncWrite, AsyncWriteExt, BufReader};

/// The value a request's `v` must have; any other is refused as a bad request.
pub const PROTOCOL_VERSION: u32 = 1;
/// The most the app reads from the helper before giving up on a request.
pub const MAX_REQUEST_BYTES: usize = 1 << 20;
/// The most the helper reads from the app (a long list of cards).
pub const MAX_RESPONSE_BYTES: usize = 4 << 20;
/// How long a client may take to send its request line.
pub const READ_TIMEOUT: Duration = Duration::from_secs(5);

/// One request line from the helper: protocol version, token, id, method and its params.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct Request {
    pub v: u32,
    pub token: String,
    pub id: u64,
    pub method: String,
    #[serde(default)]
    pub params: Value,
}

/// An error sent back to the helper: a short `code` (such as "unauthorized") and a `message` that
/// the assistant may read.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct WireError {
    pub code: String,
    pub message: String,
}

impl WireError {
    /// Builds an error from a code and a message.
    pub fn new(code: &str, message: &str) -> Self {
        WireError {
            code: code.into(),
            message: message.into(),
        }
    }
}

/// One response line: the request's `id` and `ok`, with `result` when it worked or `error` when
/// not. The field that does not apply is left out of the JSON.
#[derive(Debug, PartialEq, Serialize, Deserialize)]
pub struct Response {
    pub id: u64,
    pub ok: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub result: Option<Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error: Option<WireError>,
}

impl Response {
    /// An `ok` response for request `id` carrying `result`.
    pub fn success(id: u64, result: Value) -> Self {
        Response {
            id,
            ok: true,
            result: Some(result),
            error: None,
        }
    }
    /// A not-`ok` response for request `id` carrying `error`.
    pub fn failure(id: u64, error: WireError) -> Self {
        Response {
            id,
            ok: false,
            result: None,
            error: Some(error),
        }
    }
}

/// Why `read_line` returned no line.
#[derive(Debug)]
pub enum LineError {
    /// More than the limit arrived before a line ended.
    TooLarge,
    /// The other side closed the connection before finishing a line.
    Closed,
    Io(std::io::Error),
}

/// One line (without its newline), at most `max` bytes. Stops reading as soon as the limit is
/// passed, so a client cannot make the app buffer an endless line.
pub async fn read_line<R: AsyncBufRead + Unpin>(
    reader: &mut R,
    max: usize,
) -> Result<Vec<u8>, LineError> {
    let mut line = Vec::new();
    loop {
        let buffer = reader.fill_buf().await.map_err(LineError::Io)?;
        if buffer.is_empty() {
            return Err(LineError::Closed);
        }
        match buffer.iter().position(|&byte| byte == b'\n') {
            Some(end) => {
                if line.len() + end > max {
                    return Err(LineError::TooLarge);
                }
                line.extend_from_slice(&buffer[..end]);
                reader.consume(end + 1);
                return Ok(line);
            }
            None => {
                if line.len() + buffer.len() > max {
                    return Err(LineError::TooLarge);
                }
                line.extend_from_slice(buffer);
                let used = buffer.len();
                reader.consume(used);
            }
        }
    }
}

/// A method name is short and plain, so it can never be mistaken for anything else.
fn valid_method(method: &str) -> bool {
    !method.is_empty()
        && method.len() <= 48
        && method.bytes().all(|b| b.is_ascii_lowercase() || b == b'_')
}

/// Reads a request from one line of JSON. Errs with "bad_request" when it is not valid JSON of the
/// right shape, has another protocol version, or has a method name that is not 1 to 48 characters
/// of a-z and `_`. It does not look at the token.
pub fn parse_request(line: &[u8]) -> Result<Request, WireError> {
    let request: Request = serde_json::from_slice(line)
        .map_err(|_| WireError::new("bad_request", "The request is not valid."))?;
    if request.v != PROTOCOL_VERSION {
        return Err(WireError::new(
            "bad_request",
            "Unsupported protocol version.",
        ));
    }
    if !valid_method(&request.method) {
        return Err(WireError::new("bad_request", "Unknown method name."));
    }
    Ok(request)
}

/// A random 256-bit token, as 64 hex characters.
pub fn new_token() -> String {
    let mut bytes = [0u8; 32];
    getrandom::fill(&mut bytes).expect("the operating system provides random bytes");
    bytes.iter().map(|byte| format!("{byte:02x}")).collect()
}

/// The token the app accepts. Replaced when the user revokes access.
pub struct Token(RwLock<String>);

impl Token {
    /// A token holding `value`. An empty one accepts nothing.
    pub fn new(value: String) -> Self {
        Token(RwLock::new(value))
    }
    /// Makes `value` the accepted token from now on; the old one is no longer accepted.
    pub fn replace(&self, value: String) {
        *self.0.write().unwrap_or_else(|e| e.into_inner()) = value;
    }
    /// Compared in constant time, so response timing reveals nothing about the token.
    pub fn accepts(&self, given: &str) -> bool {
        let current = self.0.read().unwrap_or_else(|e| e.into_inner());
        !current.is_empty() && bool::from(current.as_bytes().ct_eq(given.as_bytes()))
    }
}

/// What the app does with a request that passed the checks.
pub trait Handler {
    /// Does `method` with `params` and returns the result or an error. Called only for a request
    /// with a valid shape and the accepted token.
    fn handle(
        &self,
        method: &str,
        params: Value,
    ) -> impl Future<Output = Result<Value, WireError>> + Send;
}

/// Reads one request from `stream`, checks it, hands it to `handler`, writes one response.
/// The handler is never reached by a request with a missing or wrong token.
pub async fn serve_connection<S, H>(stream: S, token: &Token, handler: &H, read_timeout: Duration)
where
    S: AsyncRead + AsyncWrite + Unpin,
    H: Handler,
{
    let (reader, mut writer) = tokio::io::split(stream);
    let mut reader = BufReader::new(reader);
    let read = tokio::time::timeout(read_timeout, read_line(&mut reader, MAX_REQUEST_BYTES)).await;
    let response = match read {
        Err(_) => Response::failure(0, WireError::new("timeout", "No request arrived in time.")),
        Ok(Err(LineError::TooLarge)) => {
            Response::failure(0, WireError::new("too_large", "The request is too large."))
        }
        Ok(Err(_)) => return,
        Ok(Ok(line)) => match parse_request(&line) {
            Err(error) => Response::failure(0, error),
            Ok(request) if !token.accepts(&request.token) => Response::failure(
                request.id,
                WireError::new(
                    "unauthorized",
                    "Access was not granted or has been revoked.",
                ),
            ),
            Ok(request) => match handler.handle(&request.method, request.params).await {
                Ok(result) => Response::success(request.id, result),
                Err(error) => Response::failure(request.id, error),
            },
        },
    };
    let Ok(mut bytes) = serde_json::to_vec(&response) else {
        return;
    };
    bytes.push(b'\n');
    let _ = writer.write_all(&bytes).await;
    let _ = writer.flush().await;
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::atomic::{AtomicUsize, Ordering};
    use tokio::io::duplex;

    #[derive(Default)]
    struct Counting(AtomicUsize);

    impl Handler for Counting {
        async fn handle(&self, method: &str, params: Value) -> Result<Value, WireError> {
            self.0.fetch_add(1, Ordering::SeqCst);
            match method {
                "echo" => Ok(params),
                _ => Err(WireError::new("unknown_method", "No such method.")),
            }
        }
    }

    fn request(token: &str, method: &str, params: Value) -> Vec<u8> {
        let mut line = serde_json::to_vec(&json!({
            "v": 1, "token": token, "id": 7, "method": method, "params": params
        }))
        .unwrap();
        line.push(b'\n');
        line
    }

    /// Sends `bytes` as a client and returns the parsed response, if any.
    async fn exchange(bytes: Vec<u8>, token: &Token, handler: &Counting) -> Option<Response> {
        let (client, server) = duplex(1 << 16);
        let serve = serve_connection(server, token, handler, Duration::from_millis(200));
        let talk = async move {
            let (read, mut write) = tokio::io::split(client);
            write.write_all(&bytes).await.unwrap();
            let mut read = BufReader::new(read);
            read_line(&mut read, MAX_RESPONSE_BYTES).await.ok()
        };
        let (_, line) = tokio::join!(serve, talk);
        line.map(|line| serde_json::from_slice(&line).unwrap())
    }

    #[tokio::test]
    async fn lines_are_cut_at_newlines_and_limited() {
        let mut data: &[u8] = b"one\ntwo\nthree";
        assert_eq!(read_line(&mut data, 10).await.unwrap(), b"one");
        assert_eq!(read_line(&mut data, 10).await.unwrap(), b"two");
        // A line that never ends is a closed connection, not a request.
        assert!(matches!(
            read_line(&mut data, 10).await,
            Err(LineError::Closed)
        ));

        let mut exact: &[u8] = b"12345\n";
        assert_eq!(read_line(&mut exact, 5).await.unwrap(), b"12345");
        let mut over: &[u8] = b"123456\n";
        assert!(matches!(
            read_line(&mut over, 5).await,
            Err(LineError::TooLarge)
        ));
        let mut endless: &[u8] = &[b'x'; 5000];
        assert!(matches!(
            read_line(&mut endless, 100).await,
            Err(LineError::TooLarge)
        ));
    }

    #[test]
    fn garbage_is_rejected_without_panicking() {
        let deep = format!("{}{}", "[".repeat(100_000), "]".repeat(100_000));
        let cases: Vec<&[u8]> = vec![
            b"",
            b"{",
            b"null",
            b"[]",
            b"\xff\xfe\x00",
            b"{\"v\":1}",
            b"{\"v\":2,\"token\":\"a\",\"id\":1,\"method\":\"ping\"}",
            b"{\"v\":1,\"token\":\"a\",\"id\":-1,\"method\":\"ping\"}",
            b"{\"v\":1,\"token\":1,\"id\":1,\"method\":\"ping\"}",
            b"{\"v\":1,\"token\":\"a\",\"id\":1,\"method\":\"\"}",
            b"{\"v\":1,\"token\":\"a\",\"id\":1,\"method\":\"Ping\"}",
            b"{\"v\":1,\"token\":\"a\",\"id\":1,\"method\":\"../x\"}",
            deep.as_bytes(),
        ];
        for case in cases {
            assert!(
                parse_request(case).is_err(),
                "{:?}",
                String::from_utf8_lossy(case)
            );
        }
        let good = parse_request(br#"{"v":1,"token":"a","id":3,"method":"list_cards"}"#).unwrap();
        assert_eq!(
            (good.id, good.method.as_str(), good.params),
            (3, "list_cards", Value::Null)
        );
    }

    #[test]
    fn tokens_are_random_and_compared_exactly() {
        let a = new_token();
        assert_eq!(a.len(), 64);
        assert!(a.bytes().all(|b| b.is_ascii_hexdigit()));
        assert_ne!(a, new_token());
        let token = Token::new(a.clone());
        assert!(token.accepts(&a));
        assert!(!token.accepts(""));
        assert!(!token.accepts(&a[..63]));
        assert!(!token.accepts(&format!("{a}0")));
        assert!(!token.accepts(&a.to_uppercase()));
        // No token set (not turned on) accepts nothing, not even an empty one.
        assert!(!Token::new(String::new()).accepts(""));
        token.replace("new".into());
        assert!(!token.accepts(&a));
        assert!(token.accepts("new"));
        // Switched off: the token is emptied, so the old one stops working and an empty one is
        // not accepted either.
        token.replace(String::new());
        assert!(!token.accepts("new"));
        assert!(!token.accepts(""));
    }

    #[tokio::test]
    async fn a_valid_request_reaches_the_handler() {
        let token = Token::new("secret".into());
        let handler = Counting::default();
        let reply = exchange(request("secret", "echo", json!({"a": 1})), &token, &handler)
            .await
            .unwrap();
        assert_eq!(reply, Response::success(7, json!({"a": 1})));
        assert_eq!(handler.0.load(Ordering::SeqCst), 1);
        let reply = exchange(request("secret", "nope", Value::Null), &token, &handler)
            .await
            .unwrap();
        assert_eq!(reply.error.unwrap().code, "unknown_method");
    }

    #[tokio::test]
    async fn a_wrong_or_missing_token_never_reaches_the_handler() {
        let token = Token::new("secret".into());
        let handler = Counting::default();
        for given in ["", "secre", "Secret", "secret ", "other"] {
            let reply = exchange(request(given, "echo", json!(1)), &token, &handler)
                .await
                .unwrap();
            assert_eq!(reply.error.unwrap().code, "unauthorized", "{given:?}");
            assert!(reply.result.is_none());
        }
        let mut no_token = serde_json::to_vec(&json!({"v":1,"id":1,"method":"echo"})).unwrap();
        no_token.push(b'\n');
        let reply = exchange(no_token, &token, &handler).await.unwrap();
        assert_eq!(reply.error.unwrap().code, "bad_request");
        // After the token is revoked the old one stops working at once.
        token.replace("rotated".into());
        let reply = exchange(request("secret", "echo", json!(1)), &token, &handler)
            .await
            .unwrap();
        assert_eq!(reply.error.unwrap().code, "unauthorized");
        assert_eq!(handler.0.load(Ordering::SeqCst), 0);
    }

    #[tokio::test]
    async fn oversized_garbage_and_silent_clients_are_dropped() {
        let token = Token::new("secret".into());
        let handler = Counting::default();
        let mut huge = vec![b'x'; MAX_REQUEST_BYTES + 10];
        huge.push(b'\n');
        let reply = exchange(huge, &token, &handler).await.unwrap();
        assert_eq!(reply.error.unwrap().code, "too_large");
        let reply = exchange(b"not json\n".to_vec(), &token, &handler)
            .await
            .unwrap();
        assert_eq!(reply.error.unwrap().code, "bad_request");
        // Connecting and saying nothing is answered with a timeout, not left hanging.
        let reply = exchange(Vec::new(), &token, &handler).await;
        assert_eq!(reply.unwrap().error.unwrap().code, "timeout");
        assert_eq!(handler.0.load(Ordering::SeqCst), 0);
    }

    /// Random and half-valid bytes never panic, never reach the handler and never pass as a request.
    /// (A fixed seed keeps a failure reproducible.)
    #[tokio::test]
    async fn random_input_is_always_refused_safely() {
        let mut state: u64 = 0x2545_F491_4F6C_DD1D;
        let mut next = move || {
            state ^= state << 13;
            state ^= state >> 7;
            state ^= state << 17;
            state
        };
        let pieces: [&[u8]; 12] = [
            b"{",
            b"}",
            b"\"",
            b":",
            b",",
            b"\"token\"",
            b"\"v\":1",
            b"\"method\":\"ping\"",
            b"[",
            b"\\u00",
            b"null",
            b"\xff\xfe",
        ];
        let token = Token::new("secret".into());
        let handler = Counting::default();
        for round in 0..300 {
            let mut bytes = Vec::new();
            for _ in 0..(next() % 40) {
                if next() % 3 == 0 {
                    bytes.push((next() % 256) as u8);
                } else {
                    bytes.extend_from_slice(pieces[(next() % 12) as usize]);
                }
            }
            bytes.retain(|byte| *byte != b'\n');
            // Whatever was sent, parsing must not panic, and nothing without the real token may pass.
            if let Ok(request) = parse_request(&bytes) {
                assert!(!token.accepts(&request.token), "round {round}: {request:?}");
            }
            bytes.push(b'\n');
            if let Some(reply) = exchange(bytes, &token, &handler).await {
                assert!(!reply.ok, "round {round}");
            }
        }
        assert_eq!(handler.0.load(Ordering::SeqCst), 0);
    }
}
