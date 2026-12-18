# AI assistants (MCP): threat model

KanaType 2.0 lets an AI assistant that the user sets up (Claude Desktop, Claude Code, Cursor and others that speak MCP) list, add, edit and delete the user's flashcards, and read, add, change and delete the texts they type. This page says what is protected, from whom, and how. It describes the code in `src-tauri/src/mcp/`, `src/lib/mcp/` and `src/components/mcp/`.

## What is protected

| Asset | Why it matters |
|---|---|
| The card library | The user's own content; deleting or corrupting it costs them work |
| The text library | Texts the user pasted or imported, which can be personal (letters, notes). Read access sends them to the AI service; changes and deletions have no undo |
| Learning memory, practice history, results | Personal learning data; never reachable through this feature |
| The user's attention and consent | Changes must be what the user agreed to |

## Design in one paragraph

An assistant starts `kanatype --mcp` (the app's own program, no window) and talks MCP to it over standard input and output. The helper passes each tool call to the **running** app over a local socket (a named pipe on Windows, a filesystem socket in a private per-user folder on Linux) together with a random key. The app hands card requests to its page, which owns the card database and shows the user a confirmation before any change. The feature is off by default; while it is off there is no socket. There is no network listener at any time.

## Who might attack, and what stops them

| Threat | Mitigation | Evidence |
|---|---|---|
| A web page in the user's browser calls KanaType (DNS rebinding, cross-site requests) | There is no HTTP server and no TCP port. stdio and a local socket cannot be reached from a browser | No TCP or HTTP listener exists in the code (`src-tauri/src` has no `TcpListener`, and the page's CSP `connect-src` allows only IPC) |
| Another user on the same computer connects to the socket | Every request needs a 256-bit random key kept in a file in the user's own app data folder (mode 0600 on Linux); compared in constant time | `wire.rs` tests: wrong, missing, truncated, upper-cased and old keys never reach the handler |
| Another user on the same computer takes the socket name first (squatting) and waits for the helper, to receive the key and the requests or to answer with forged results | The app is the one that creates the endpoint, and refuses to start listening when the name is already taken (Settings says so). Linux: the socket is a filesystem socket in a `0700` folder of its own user (`$XDG_RUNTIME_DIR/kanatype/mcp.sock`, or the app data folder), the folder is refused when it belongs to someone else, and the helper reads the server's credentials and refuses to send anything unless its user id is the helper's own. Windows: the pipe is created as the first instance with a security descriptor that grants only the current user, and the helper checks that the server's process runs as its own user SID. When it refuses, the key is never written. The key file is deleted when the feature is switched off and when the app quits | `endpoint.rs` tests: `a_process_that_is_not_ours_is_refused`, `a_pipe_limited_to_someone_else_refuses_us` (Windows), `the_folder_is_made_private`, `a_looser_folder_of_ours_is_tightened`, `a_file_that_is_not_a_socket_is_never_replaced`, `a_stale_socket_is_removed_and_a_live_one_is_not` (Unix; they run in the Linux CI job); `bridge.rs`: `binding_a_name_that_is_taken_fails`, `the_token_file_is_deleted_and_a_missing_one_is_fine` |
| A program running as the same user reads the key and calls the tools | **Not prevented**: such a program can already read the card database directly. The confirmation still applies to its changes | Residual risk, below |
| A stale copy of the key (a backup, a screenshot of the file) | A new key is made every time the feature is switched on and every time the app starts with it on; the old one stops working at once | `tokens_are_random_and_compared_exactly` (`wire.rs`); the key is made in `set_enabled` (`bridge.rs`) |
| A flood or an oversized request | One request line, at most 1 MiB; 5 s to send it; 8 requests at once; at most 200 cards or ids per call and 500 cards per page | `wire.rs` tests (oversized, silent, garbage); `tools.test.ts` limits |
| Malformed or hostile messages | Strict parser (version, method name pattern, JSON depth limit); random-input test finds no panic and no pass without the key | `garbage_is_rejected_without_panicking`, `random_input_is_always_refused_safely` |
| The assistant is tricked (prompt injection), for example by a card or imported file that says "delete everything" | Card text is returned as data. Every change shows the user exactly what will change (cards or text titles named, before and after, "cannot be undone") and waits; Decline is the default; one confirmation at a time; no confirmation answers itself (it expires after 55 s and counts as no) | `session.test.ts`, `McpConfirmDialog.test.tsx` |
| The user switches on "Always allow changes" and then regrets it | Off by default; says plainly that deleted cards cannot be brought back; switching the whole feature off also switches it off | `McpSettings.test.tsx` |
| The assistant reads more than it should | Only ten methods (five for cards, five for texts) are forwarded by the app, by name; they return question, answers, folder and labels, and a text's title, size and content. Memory, history, results and when a text was practised have no method at all | `bridge.rs` test (unknown names refused, nothing queued); `tools.test.ts` lists the exact keys a card has |
| A tool call while the app is closed or off | The helper answers with one plain sentence; nothing is queued or retried | `every_failure_reads_as_one_plain_sentence` (`mod.rs`), `a_failed_delivery_and_a_closed_app_are_reported` (`bridge.rs`) |
| Card content shown as markup (script injection into the confirmation) | The page renders text only | `McpConfirmDialog.test.tsx` (an `<img onerror>` card is shown as text) |
| A tool result that is huge | The app's answer is capped at 4 MiB; a page of cards is at most 500 | `wire.rs`, `tools.ts` |
| "Ask your assistant to do it": the assistant is told to read a file, which could be changed to hold other instructions | The file is written by the app on this computer, from the installed program's path, each time the section is shown, so an edit is overwritten; it comes from the user's own clipboard message, not from a web page; it holds no key, links nothing and asks the assistant to get the user's yes before changing anything. A program that can already write in the user's data folder can do more than this | `guide.test.ts`, `bridge.rs` |

## What leaves the computer

KanaType itself sends nothing. The assistant program sends what it reads to the AI service it uses, and that is the user's choice of assistant. What an assistant can read is listed in `docs/PRIVACY_INVENTORY.md` and in the Settings text next to the switch.

## Residual risks, stated plainly

1. A program running as the same user is trusted as much as the user. The key and the confirmation do not stop it from reading the database file directly, nor do they claim to.
2. With "Always allow changes" on, an assistant (or whoever controls its instructions) can delete cards without asking. The setting is off by default and says so.
3. An assistant that does not wait long enough for a confirmation (some stop at 60 s) sees a failure; the change is not made. The app answers after 55 s so the assistant usually gets a readable message.
4. The page can run any SQL on the learning database (`sql:allow-execute` in `src-tauri/capabilities/`), including `ATTACH`. Only script injected into the page could abuse this. The CSP allows no remote script, and card and text content is rendered as text. The plugin's `sql:allow-load` is not granted, because the app opens its database through its own command.
5. The Linux build was exercised by hand on 2026-12-12 (the socket, the key file's mode, a wrong against the right key, and real calls from Claude Code). That was before the socket became a filesystem socket in a private folder with a user check, and before `delete_texts` existed, so neither was run on Linux by hand. The Unix tests for the new socket run in CI on Linux; a hand check on Linux of the current build is still to be done.

## Out of scope

Drawing practice, results and learning memory are not exposed. Deleting texts is offered like deleting cards (`delete_texts`): the question names the titles and sizes, never the content, says it cannot be undone, and Decline is the default. Practice results of a deleted text stay, without the text.

**Reading texts has no confirmation**, like reading cards. Texts can be more personal than cards, so the Settings text names them next to the switch. Adding, changing or deleting a text always asks first unless "Always allow changes" is on.
