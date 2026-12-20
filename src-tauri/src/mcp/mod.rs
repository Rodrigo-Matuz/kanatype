//! AI assistants (MCP). `kanatype --mcp` is the helper an assistant starts: it speaks MCP on
//! stdin and stdout, and passes each tool call to the running app over a local socket
//! (`client`, `bridge`, `wire`). No network port is opened, and without the app running every
//! tool says so.

pub mod bridge;
pub mod client;
pub mod endpoint;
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
use serde::Serialize;
use serde_json::{json, Value};

use client::CallError;

/// A little longer than the app waits for the learner (60 s), so its own answer arrives first.
const WAIT_FOR_APP: Duration = Duration::from_secs(65);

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

/// A successful tool result holding `message` as its one text block.
fn text(message: String) -> CallToolResult {
    CallToolResult::success(vec![ContentBlock::text(message)])
}

/// A tool result marked as an error, holding `message` as its one text block.
fn failure(message: String) -> CallToolResult {
    CallToolResult::error(vec![ContentBlock::text(message)])
}

/// Sends one tool call to the app and turns its answer into a tool result.
async fn forward(method: &str, params: impl Serialize) -> CallToolResult {
    let params = serde_json::to_value(params).unwrap_or(Value::Null);
    match client::call(method, params, WAIT_FOR_APP).await {
        Ok(answer) => text(answer.to_string()),
        Err(error) => failure(explain(error)),
    }
}

// NOTE: the notes on the argument structs and the tool methods below are plain `//` comments, not
// `///` doc comments, on purpose. schemars and rmcp send doc comments to the assistant as the
// description of a tool and of its arguments, so a `///` here would change what an assistant is told.
// Arguments of the `ping` tool.
#[derive(Debug, serde::Deserialize, schemars::JsonSchema)]
struct PingParams {
    /// Anything; it is sent back unchanged. Plain strings, not `Option`: a nullable type makes the
    /// tool schema less portable between assistants.
    #[serde(default)]
    message: String,
}

// Arguments of the `list_cards` tool; sent to the app as its params.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct ListCardsParams {
    /// Only cards in this folder and the folders inside it, such as "Japanese::Food". Empty for all.
    #[serde(default)]
    folder: String,
    /// Only cards with this label. Empty for all.
    #[serde(default)]
    label: String,
    /// How many cards to return, at most 500. 0 means the default of 100.
    #[serde(default)]
    limit: u32,
    /// How many matching cards to skip, to read the next page.
    #[serde(default)]
    offset: u32,
}

// One card in `add_cards`.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct NewCard {
    /// What the learner is asked: usually Japanese text.
    question: String,
    /// The answers the learner may type. Leave the list empty for a card with no typed answer
    /// (the learner just says whether they remembered it).
    #[serde(default)]
    answers: Vec<String>,
    /// The folder for this card, such as "Japanese::Food" (a folder inside a folder is written with
    /// two colons). Empty to use the folder given for the whole call.
    #[serde(default)]
    folder: String,
    /// Short labels, such as "n5" or "food".
    #[serde(default)]
    labels: Vec<String>,
}

// Arguments of the `add_cards` tool; sent to the app as its params.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct AddCardsParams {
    /// The cards to add, at most 200 per call.
    cards: Vec<NewCard>,
    /// The folder for cards that do not name their own. Empty for no folder.
    #[serde(default)]
    folder: String,
}

// Arguments of the `update_card` tool; sent to the app as its params.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct UpdateCardParams {
    /// The card's id, from list_cards.
    id: String,
    /// The new question.
    question: String,
    /// The new answers. This replaces the old ones.
    #[serde(default)]
    answers: Vec<String>,
    /// The new folder. This replaces the old one; empty for no folder.
    #[serde(default)]
    folder: String,
    /// The new labels. This replaces the old ones.
    #[serde(default)]
    labels: Vec<String>,
}

// Arguments of the `delete_cards` tool; sent to the app as its params.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct DeleteCardsParams {
    /// The ids of the cards to delete, from list_cards. At most 200.
    ids: Vec<String>,
}

// Arguments of the `delete_texts` tool; sent to the app as its params.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct DeleteTextsParams {
    /// The ids of the texts to delete, from list_texts. At most 200.
    ids: Vec<String>,
}

// Arguments of the `get_text` tool; sent to the app as its params.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct GetTextParams {
    /// The text's id, from list_texts.
    id: String,
    /// How many characters to skip, to read the next part of a long text. Use `nextOffset` from the
    /// previous answer.
    #[serde(default)]
    offset: u32,
    /// How many characters to return, at most 100000. 0 means the default of 20000.
    #[serde(default)]
    limit: u32,
}

// Arguments of the `add_text` tool; sent to the app as its params.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct AddTextParams {
    /// The text to add, such as a passage, a song or a dialogue the learner wants to type. At most
    /// 2 MB.
    content: String,
    /// A short title. Empty to use the first line.
    #[serde(default)]
    title: String,
}

// One find-and-replace in `update_text`.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct Replacement {
    /// The exact words to find in the text, with the same spaces and line breaks. They must appear
    /// once in the text: include some words around them if needed.
    find: String,
    /// What to put there. Empty to remove the words.
    replace: String,
}

// Arguments of the `update_text` tool; sent to the app as its params.
#[derive(Debug, Serialize, serde::Deserialize, schemars::JsonSchema)]
struct UpdateTextParams {
    /// The text's id, from list_texts.
    id: String,
    /// A new title. Empty to keep the title.
    #[serde(default)]
    title: String,
    /// Replacements, applied in order. Use this (and `append`) to change part of a text.
    #[serde(default)]
    replacements: Vec<Replacement>,
    /// Words to add at the end of the text, on a new line. Empty to add nothing.
    #[serde(default)]
    append: String,
    /// The whole new text, replacing the old one. Only for a rewrite; it cannot be combined with
    /// `replacements` or `append`. Empty to keep the text.
    #[serde(default)]
    content: String,
}

/// The MCP server the helper runs. Each of its methods is one tool the assistant can call.
#[derive(Clone)]
struct KanaType;

#[tool_router]
impl KanaType {
    // Tool `ping`: asks the app for its version. Returns "pong from the running KanaType
    // <version>" with the `message` appended when it is not empty (the helper adds it; the app
    // does not echo it). When the app cannot be reached, returns an error result with a plain
    // sentence.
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

    // Tool `list_folders`: forwards the request to the app and returns its JSON answer as text.
    // The page answers it without asking the user. An error result with a plain sentence, never
    // `Err`, when the app cannot be reached or refuses.
    #[tool(
        description = "Lists the folders the learner has put their flashcards in, with how many cards each holds, and the total number of cards. Read only."
    )]
    async fn list_folders(&self) -> Result<CallToolResult, McpError> {
        Ok(forward("list_folders", json!({})).await)
    }

    // Tool `list_cards`: forwards the request to the app and returns its JSON answer as text. The
    // page answers it without asking the user. An error result with a plain sentence, never `Err`,
    // when the app cannot be reached or refuses.
    #[tool(
        description = "Lists the learner's flashcards: id, question, accepted answers, folder and labels. It never includes how well a card is known or any practice history. Use the ids with update_card and delete_cards. Read only."
    )]
    async fn list_cards(
        &self,
        Parameters(params): Parameters<ListCardsParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(forward("list_cards", params).await)
    }

    // Tool `list_texts`: forwards the request to the app and returns its JSON answer as text. The
    // page answers it without asking the user. An error result with a plain sentence, never `Err`,
    // when the app cannot be reached or refuses.
    #[tool(
        description = "Lists the texts the learner keeps for typing practice: id, title and length in characters. It never includes when a text was practised or any results. Read only."
    )]
    async fn list_texts(&self) -> Result<CallToolResult, McpError> {
        Ok(forward("list_texts", json!({})).await)
    }

    // Tool `get_text`: forwards the request to the app and returns its JSON answer as text. The
    // page answers it without asking the user. An error result with a plain sentence, never `Err`,
    // when the app cannot be reached or refuses.
    #[tool(
        description = "Reads one of the learner's texts by id (from list_texts). A long text comes in parts: when the answer has a nextOffset, call again with it as offset. Read only."
    )]
    async fn get_text(
        &self,
        Parameters(params): Parameters<GetTextParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(forward("get_text", params).await)
    }

    // Tool `add_text`: forwards the request to the app, which asks the user to confirm in its
    // window unless "Always allow" is on. Waits up to 65 s for the answer and returns it as text.
    // An error result with a plain sentence, never `Err`, when the app cannot be reached or the
    // user declines.
    #[tool(
        description = "Adds a text to the learner's text library for typing practice. A text that is already there is not added twice. KanaType asks the user to confirm this in the app before anything changes, unless they turned on \"Always allow\" in KanaType's Settings > AI assistants. The call waits up to about a minute for their answer. If they decline or do not answer, nothing is changed: do not retry without asking them, and you may suggest they turn on \"Always allow\" if they trust you with changes."
    )]
    async fn add_text(
        &self,
        Parameters(params): Parameters<AddTextParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(forward("add_text", params).await)
    }

    // Tool `update_text`: forwards the request to the app, which asks the user to confirm in its
    // window unless "Always allow" is on. Waits up to 65 s for the answer and returns it as text.
    // An error result with a plain sentence, never `Err`, when the app cannot be reached or the
    // user declines.
    #[tool(
        description = "Changes one of the learner's texts, by id (from list_texts). To change part of it, send `replacements` (exact words to find and what to put instead; each must appear once) and/or `append` (words added at the end); read the text with get_text first so the words match exactly. To rewrite all of it, send `content`. You can also send a new `title`. Fields you leave empty stay as they are. KanaType asks the user to confirm this in the app before anything changes, unless they turned on \"Always allow\" in KanaType's Settings > AI assistants. The call waits up to about a minute for their answer. If they decline or do not answer, nothing is changed: do not retry without asking them, and you may suggest they turn on \"Always allow\" if they trust you with changes."
    )]
    async fn update_text(
        &self,
        Parameters(params): Parameters<UpdateTextParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(forward("update_text", params).await)
    }

    // Tool `add_cards`: forwards the request to the app, which asks the user to confirm in its
    // window unless "Always allow" is on. Waits up to 65 s for the answer and returns it as text.
    // An error result with a plain sentence, never `Err`, when the app cannot be reached or the
    // user declines.
    #[tool(
        description = "Adds flashcards for the learner. Cards that already exist in the same folder with the same question and answers are skipped. KanaType asks the user to confirm this in the app before anything changes, unless they turned on \"Always allow\" in KanaType's Settings > AI assistants. The call waits up to about a minute for their answer. If they decline or do not answer, nothing is changed: do not retry without asking them, and you may suggest they turn on \"Always allow\" if they trust you with changes."
    )]
    async fn add_cards(
        &self,
        Parameters(params): Parameters<AddCardsParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(forward("add_cards", params).await)
    }

    // Tool `update_card`: forwards the request to the app, which asks the user to confirm in its
    // window unless "Always allow" is on. Waits up to 65 s for the answer and returns it as text.
    // An error result with a plain sentence, never `Err`, when the app cannot be reached or the
    // user declines.
    #[tool(
        description = "Changes one flashcard. Pass every field: the question, answers, folder and labels all replace the old values, so read the card with list_cards first and send back what should stay. KanaType asks the user to confirm this in the app before anything changes, unless they turned on \"Always allow\" in KanaType's Settings > AI assistants. The call waits up to about a minute for their answer. If they decline or do not answer, nothing is changed: do not retry without asking them, and you may suggest they turn on \"Always allow\" if they trust you with changes."
    )]
    async fn update_card(
        &self,
        Parameters(params): Parameters<UpdateCardParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(forward("update_card", params).await)
    }

    // Tool `delete_cards`: forwards the request to the app, which asks the user to confirm in its
    // window unless "Always allow" is on. Waits up to 65 s for the answer and returns it as text.
    // An error result with a plain sentence, never `Err`, when the app cannot be reached or the
    // user declines.
    #[tool(
        description = "Deletes flashcards by id. This cannot be undone. KanaType asks the user to confirm this in the app before anything changes, unless they turned on \"Always allow\" in KanaType's Settings > AI assistants. The call waits up to about a minute for their answer. If they decline or do not answer, nothing is changed: do not retry without asking them, and you may suggest they turn on \"Always allow\" if they trust you with changes."
    )]
    async fn delete_cards(
        &self,
        Parameters(params): Parameters<DeleteCardsParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(forward("delete_cards", params).await)
    }

    // Tool `delete_texts`: forwards the request to the app, which asks the user to confirm in its
    // window unless "Always allow" is on. Waits up to 65 s for the answer and returns it as text.
    // An error result with a plain sentence, never `Err`, when the app cannot be reached or the
    // user declines.
    #[tool(
        description = "Deletes texts from the learner's text library by id (from list_texts). This cannot be undone. Their practice results stay, without the text. KanaType asks the user to confirm this in the app, naming the titles, before anything changes, unless they turned on \"Always allow\" in KanaType's Settings > AI assistants. The call waits up to about a minute for their answer. If they decline or do not answer, nothing is changed: do not retry without asking them, and you may suggest they turn on \"Always allow\" if they trust you with changes."
    )]
    async fn delete_texts(
        &self,
        Parameters(params): Parameters<DeleteTextsParams>,
    ) -> Result<CallToolResult, McpError> {
        Ok(forward("delete_texts", params).await)
    }
}

// What the assistant is told about this server before it calls anything (the macro needs literals).
#[tool_handler(
    name = "kanatype",
    instructions = "KanaType is a Japanese kana and kanji practice app. These tools read and change the learner's own flashcards, and read, add, change and delete the texts they type, while the KanaType app is open. Changes ask the learner to confirm in the app."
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
