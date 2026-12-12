//! AI assistants (MCP). `kanatype --mcp` is the helper an assistant starts: it speaks MCP on
//! stdin and stdout, and passes each tool call to the running app over a local socket
//! (`client`, `bridge`, `wire`). No network port is opened, and without the app running every
//! tool says so.

pub mod bridge;
pub mod client;
pub mod paths;
pub mod wire;

use std::time::Duration;

use rmcp::{
    handler::server::wrapper::Parameters,
    model::{CallToolResult, ContentBlock},
    schemars, tool, tool_handler, tool_router,
    transport::stdio,
    ErrorData as McpError, ServerHandler, ServiceExt,
};
use serde_json::json;

use client::CallError;

/// Long enough for the user to read and answer a confirmation in the app.
const WAIT_FOR_APP: Duration = Duration::from_secs(130);

/// What the assistant reads when a call did not work. Always one plain sentence it can pass on.
fn explain(error: CallError) -> String {
    match error {
        CallError::Unavailable => "KanaType is not available. Ask the user to open the KanaType app and to switch on \"AI assistants\" in its Settings, then try again.".into(),
        CallError::Rejected(error) => match error.code.as_str() {
            "unauthorized" => "KanaType did not accept this connection. The user may have revoked access in Settings > AI assistants; ask them to check it.".into(),
            _ => error.message,
        },
        CallError::Broken(message) => format!("The connection to KanaType failed: {message}"),
    }
}

fn text(message: String) -> CallToolResult {
    CallToolResult::success(vec![ContentBlock::text(message)])
}

fn failure(message: String) -> CallToolResult {
    CallToolResult::error(vec![ContentBlock::text(message)])
}

#[derive(Debug, serde::Deserialize, schemars::JsonSchema)]
struct PingParams {
    /// Anything; it is sent back unchanged. Plain strings, not `Option`: a nullable type makes the
    /// tool schema less portable between assistants.
    #[serde(default)]
    message: String,
}

#[derive(Clone)]
struct KanaType;

#[tool_router]
impl KanaType {
    #[tool(
        description = "Checks that the connection to the running KanaType app works. Returns the app version."
    )]
    async fn ping(
        &self,
        Parameters(PingParams { message }): Parameters<PingParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(
            match client::call("ping", json!({ "message": message }), WAIT_FOR_APP).await {
                Ok(answer) => text(format!(
                    "pong from the running {} {}{}",
                    answer["app"].as_str().unwrap_or("KanaType"),
                    answer["version"].as_str().unwrap_or("?"),
                    if message.is_empty() {
                        String::new()
                    } else {
                        format!(": {message}")
                    }
                )),
                Err(error) => failure(explain(error)),
            },
        )
    }
}

// What the assistant is told about this server before it calls anything (the macro needs literals).
#[tool_handler(
    name = "kanatype",
    instructions = "KanaType is a Japanese kana and kanji practice app. These tools work on the learner's own flashcards while the KanaType app is open."
)]
impl ServerHandler for KanaType {}

/// Runs the helper until the assistant closes the connection. Returns the process exit code.
pub fn run_helper() -> i32 {
    let runtime = match tokio::runtime::Builder::new_multi_thread()
        .enable_all()
        .build()
    {
        Ok(runtime) => runtime,
        Err(error) => {
            eprintln!("kanatype --mcp: cannot start: {error}");
            return 1;
        }
    };
    runtime.block_on(async {
        let service = match KanaType.serve(stdio()).await {
            Ok(service) => service,
            Err(error) => {
                eprintln!("kanatype --mcp: {error}");
                return 1;
            }
        };
        match service.waiting().await {
            Ok(_) => 0,
            Err(error) => {
                eprintln!("kanatype --mcp: {error}");
                1
            }
        }
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn every_failure_reads_as_one_plain_sentence() {
        let text = explain(CallError::Unavailable);
        assert!(text.contains("open the KanaType app") && text.contains("AI assistants"));
        let denied = explain(CallError::Rejected(wire::WireError::new(
            "denied",
            "The user said no.",
        )));
        assert_eq!(denied, "The user said no.");
        assert!(explain(CallError::Rejected(wire::WireError::new(
            "unauthorized",
            "x"
        )))
        .contains("revoked"));
        assert!(explain(CallError::Broken("late".into())).contains("late"));
    }
}
