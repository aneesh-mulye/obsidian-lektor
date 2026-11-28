# Changelog

Each release's notes are the section for its version below; the release workflow publishes them as the GitHub release's description and refuses to release a version that has no section here.

## 0.1.5

- When you share a selection, Lektor checks proposed edits and findings only against the passages you shared. A matching phrase elsewhere in the note no longer affects the result. Older selection-only review cards appear as stale if Lektor cannot verify their positions.
- Sharing requests now respect changes you make while the approval card is open, including switching notes or changing attachment permissions.
- Reverting a proposed note checks for unsaved editor changes before moving it to the trash. Creating a proposed note also rechecks its destination when you click Create.
- If a compatible model server may already have received a generation request, Lektor asks you to use Regenerate before trying again. Stopping a stalled stream now ends the reply, and Lektor removes API keys before shortening server error messages.
- Claude Code and Codex recheck the installed CLI version before a chat. Codex also verifies the complete tool list and both MCP resource lists for direct-tool models.
- Deleting a chat waits for pending saves so an earlier save cannot bring the chat back.

## 0.1.4

Addresses the Community directory's review of 0.1.3.

- Setting and tool-argument names in error messages are built key by key instead of by joining a list with dots, which the review's scanner read as a domain name assembled at runtime. Messages read the same.

## 0.1.3

Addresses the Community directory's review of 0.1.2.

- Links in replies are tidied by Lektor's copy of the URL parser markdown-it uses (mdurl), which checks host names without splitting and joining them. The review's scanner took that splitting for hidden network endpoints. Links behave exactly as before.
- The README section "What Lektor's code can reach" explains the file system and program access the review lists under Behavior.

## 0.1.2

Addresses the Community directory's review of 0.1.1.

- Links to international domain names in replies are converted by the platform's own URL parser instead of the bundled punycode library, which the review's scanner mistook for hidden network endpoints. A link written in ASCII form (`xn--…`) now keeps that form in its text, so a look-alike domain shows for what it is.
- Release files now come with GitHub artifact attestations, so anyone can check they were built from this repository.
- The README says exactly what Lektor's code does with the file system, with programs it starts, and with the vault.

## 0.1.1

Fixes the warnings from the Community directory's first review.

- Findings in a note are underlined with a dotted border instead of a styled text underline, which older Obsidian versions only partly support. They look the same.
- A popover in the context bar no longer refers to `globalThis`, for compatibility with popout windows.
- For models without tool calling, proposed edits and findings are read whole even when they contain backticks, for example an edit to a note with a code block. Before, the backticks ended the block early and the proposal was lost.

## 0.1.0

First release of Lektor: a sidebar chat for reviewing your notes with an LLM that sees only what you share.

- Proofread, find garden-path sentences and fact-check, or write your own presets.
- Use a local model (Ollama, or any OpenAI- or Anthropic-compatible server), or Claude Code or Codex on your own subscription, locked down so they can't read your files.
- Every proposed edit is shown as a diff, in the sidebar or inline in the note, and applied only when you accept it, hunk by hunk.
- The model sees only the context you attach; when it asks for more, you decide what to share.

Desktop only; requires Obsidian 1.15.1 or later.
