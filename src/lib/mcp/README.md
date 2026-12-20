# AI assistants (MCP), frontend side

An assistant (Claude, ChatGPT and so on) can read and, with the learner's approval, change their cards and
texts. The assistant starts `kanatype --mcp`, a helper that talks to the running app over a local socket; the
app's side is in [`src-tauri/src/mcp`](../../../src-tauri/src/mcp). This folder is what the webview does when a
request arrives. Desktop only.

The security model is in [`docs/MCP_THREAT_MODEL.md`](../../../docs/MCP_THREAT_MODEL.md). Read it before
changing anything here.

## What to keep true

- **Only cards and texts are reachable.** Learning memory, history and results have no tool at all. A new tool
  is a new way for personal data to leave the computer; add it to the threat model in the same change.
- **A change waits for the learner's yes.** The confirmation shows exactly what will change, Decline is the
  default, one at a time, and it expires (counts as no). "Always allow changes" is off by default.
- **Card text is data**: it is rendered as text, never as markup, and never as instructions.
- **The token is checked in Rust, before a request reaches the webview** (`src-tauri/src/mcp/wire.rs`). Only the
  ten named methods are forwarded.
- The request log keeps which tool, when, how it ended and how many cards, never their content, and only in
  memory.

## Files

| File | What it does |
|---|---|
| `tools.ts` | The ten methods an assistant may call (five for cards, five for texts), with their limits. |
| `textTools.ts` | The text half of those methods. |
| `session.ts` | Handles one request from the bridge: runs read tools, asks for confirmation before a change, and replies. |
| `client.ts` | The wrappers around the Rust commands (`mcp_set_enabled`, `mcp_ready`, `mcp_reply`, ...), and the listener for requests from the bridge. |
| `connect.ts` | The text a person copies into an assistant to connect it. |
| `guide.ts` | The Markdown guide the assistant reads (written by the app, English whatever the app's language). |
| `log.ts` | The last requests, for Settings > AI assistants (in memory). |
| `status.ts` | Why the connection could not be switched on, shown next to the switch. |

The pieces on screen are in `src/components/mcp/` (`McpBridge`, `McpConfirmDialog`, `McpSettings`).
