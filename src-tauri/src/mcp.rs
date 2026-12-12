//! `kanatype --mcp`: the helper an AI assistant starts to use KanaType over MCP (stdio).
//!
//! The helper is the app's own executable, branching at the top of `main()` before any window or
//! webview exists. It opens no network port: the assistant talks to it through its standard input
//! and output. (Later batches connect it to the running app through a local socket.)

use rmcp::{
    handler::server::wrapper::Parameters, schemars, tool, tool_handler, tool_router,
    transport::stdio, ServerHandler, ServiceExt,
};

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
    #[tool(description = "Checks that the connection to KanaType works. Returns the app version.")]
    fn ping(&self, Parameters(PingParams { message }): Parameters<PingParams>) -> String {
        format!(
            "pong from KanaType {}{}",
            env!("CARGO_PKG_VERSION"),
            if message.is_empty() {
                String::new()
            } else {
                format!(": {message}")
            }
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
