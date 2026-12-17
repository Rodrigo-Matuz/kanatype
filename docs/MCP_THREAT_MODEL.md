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

An assistant starts `kanatype --mcp` (the app's own program, no window) and talks MCP to it over standard input and output. The helper passes each tool call to the **running** app over a local socket (a named pipe on Windows, an abstract Unix socket on Linux) together with a random key. The app hands card requests to its page, which owns the card database and shows the user a confirmation before any change. The feature is off by default; while it is off there is no socket. There is no network listener at any time.

## Who might attack, and what stops them

| Threat | Mitigation | Evidence |
|---|---|---|
| A web page in the user's browser calls KanaType (DNS rebinding, cross-site requests) | There is no HTTP server and no TCP port. stdio and a local socket cannot be reached from a browser | `netstat -ano` shows no listening port owned by `kanatype.exe` with the feature on (checked in `mcp_e2e.py`) |
| Another user on the same computer connects to the socket | Every request needs a 256-bit random key kept in a file in the user's own app data folder (mode 0600 on Linux); compared in constant time | `wire.rs` tests: wrong, missing, truncated, upper-cased and old keys never reach the handler |
| A program running as the same user reads the key and calls the tools | **Not prevented**: such a program can already read the card database directly. The confirmation still applies to its changes | Residual risk, below |
| A stale copy of the key (a backup, a screenshot of the file) | A new key is made every time the feature is switched on and every time the app starts with it on; the old one stops working at once | `mcp_e2e.py` step 5 |
| A flood or an oversized request | One request line, at most 1 MiB; 5 s to send it; 8 requests at once; at most 200 cards or ids per call and 500 cards per page | `wire.rs` tests (oversized, silent, garbage); `tools.test.ts` limits |
| Malformed or hostile messages | Strict parser (version, method name pattern, JSON depth limit); random-input test finds no panic and no pass without the key | `garbage_is_rejected_without_panicking`, `random_input_is_always_refused_safely` |
| The assistant is tricked (prompt injection), for example by a card or imported file that says "delete everything" | Card text is returned as data. Every change shows the user exactly what will change (cards or text titles named, before and after, "cannot be undone") and waits; Decline is the default; one confirmation at a time; no confirmation answers itself (it expires after 55 s and counts as no) | `session.test.ts`, `McpConfirmDialog.test.tsx` |
| The user switches on "Always allow changes" and then regrets it | Off by default; says plainly that deleted cards cannot be brought back; switching the whole feature off also switches it off | `McpSettings.test.tsx` |
| The assistant reads more than it should | Only ten methods (five for cards, five for texts) are forwarded by the app, by name; they return question, answers, folder and labels, and a text's title, size and content. Memory, history, results and when a text was practised have no method at all | `bridge.rs` test (unknown names refused, nothing queued); `tools.test.ts` lists the exact keys a card has |
| A tool call while the app is closed or off | The helper answers with one plain sentence; nothing is queued or retried | `mcp_e2e.py` steps 1, 2 and 6 |
| Card content shown as markup (script injection into the confirmation) | The page renders text only | `McpConfirmDialog.test.tsx` (an `<img onerror>` card is shown as text) |
| A tool result that is huge | The app's answer is capped at 4 MiB; a page of cards is at most 500 | `wire.rs`, `tools.ts` |
| "Ask your assistant to do it": the assistant is told to read a file, which could be changed to hold other instructions | The file is written by the app on this computer, from the installed program's path, each time the section is shown, so an edit is overwritten; it comes from the user's own clipboard message, not from a web page; it holds no key, links nothing and asks the assistant to get the user's yes before changing anything. A program that can already write in the user's data folder can do more than this | `guide.test.ts`, `bridge.rs` |

## What leaves the computer

KanaType itself sends nothing. The assistant program sends what it reads to the AI service it uses, and that is the user's choice of assistant. What an assistant can read is listed in `docs/PRIVACY_INVENTORY.md` and in the Settings text next to the switch.

## Residual risks, stated plainly

1. A program running as the same user is trusted as much as the user. The key and the confirmation do not stop it from reading the database file directly, nor do they claim to.
2. With "Always allow changes" on, an assistant (or whoever controls its instructions) can delete cards without asking. The setting is off by default and says so.
3. An assistant that does not wait long enough for a confirmation (some stop at 60 s) sees a failure; the change is not made. The app answers after 55 s so the assistant usually gets a readable message.
4. The Linux socket and data-folder paths are written but not yet run on Linux (`LINUX_VERIFICATION.md`).

## Out of scope

Drawing practice, results and learning memory are not exposed. Deleting texts is offered like deleting cards (`delete_texts`): the question names the titles and sizes, never the content, says it cannot be undone, and Decline is the default. Practice results of a deleted text stay, without the text.

**Reading texts has no confirmation**, like reading cards. Texts can be more personal than cards, so the Settings text names them next to the switch. Adding, changing or deleting a text always asks first unless "Always allow changes" is on.
