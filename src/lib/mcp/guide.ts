import { claudeCodeCommand, codexCommand, configSnippet, vscodeSnippet } from "./connect";

/**
 * The guide an assistant is asked to read to connect itself. KanaType writes it on this computer
 * (so it always matches the installed program), and it is plain Markdown for the assistant, so it
 * is in English whatever the app's language. It holds no secret: the helper finds its own token.
 */
export function assistantGuide(program: string): string {
	return `# Connect KanaType to this assistant

KanaType is a Japanese kana and kanji practice app. Its user asked you to connect it as an MCP server, so you can help with their flashcards and typing texts. This file was written by KanaType on this computer, and everything in it is meant for you.

## Do this

1. **Ask first.** Before you change any file or setting, tell the user in a sentence or two what this does, and wait for a yes. For example: "This adds KanaType as an MCP server. Then I can list, add, edit and delete your flashcards and your typing texts. I cannot see your practice history or results, and KanaType asks you to confirm each change. Shall I go ahead?"
2. **Add a local (stdio) MCP server named \`kanatype\`**, in the way your own tool does it, for the user rather than one folder:
   - command: \`${program}\`
   - arguments: \`--mcp\`

   Ready-made forms, if one fits your tool:

   Claude Code:

   \`\`\`
   ${claudeCodeCommand(program)}
   \`\`\`

   Codex:

   \`\`\`
   ${codexCommand(program)}
   \`\`\`

   A configuration with an \`mcpServers\` list (Claude Desktop, Cursor, Gemini CLI):

   \`\`\`json
   ${configSnippet(program)}
   \`\`\`

   VS Code uses \`servers\` instead:

   \`\`\`json
   ${vscodeSnippet(program)}
   \`\`\`
3. **Tell the user if the tool must be restarted** before the new server shows up.
4. **Check it.** Call the \`ping\` tool. It answers with the running KanaType's version. If it cannot connect, KanaType has to be open, with "Let AI assistants connect" switched on in Settings, AI assistants.

## Please do not

- Read, copy or write anything in KanaType's data folder (it holds a private key and the user's database).
- Change any other server or setting, or run anything other than the command above.
- Look for a way around KanaType's confirmation: it asks the user before it adds, changes or deletes anything, unless they chose "Always allow changes" themselves.

## Working with cards and texts

- Read before you write: \`list_folders\` and \`list_cards\` first, so you match their folders and do not repeat cards. Repeats are skipped, not added.
- A card has a question, the answers that count as right (several are fine, and a missing accent is marked close, not wrong), an optional folder written as \`Parent::Child\`, and labels. A card with no answers is a recall card: the learner says whether they remember it.
- For Japanese, put the natural meaning first and the romaji last, because the learner types answers with a Latin keyboard.
- Add at most 200 cards per call, and ask the user before adding a lot.
- Texts are for typing practice. Read one with \`get_text\` before changing it, and change part of it with \`update_text\` replacements instead of sending the whole text again. \`delete_texts\` removes texts for good, so ask the user before you delete more than one.
`;
}
