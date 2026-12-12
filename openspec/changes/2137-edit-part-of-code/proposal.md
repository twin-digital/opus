---
issue: https://github.com/twin-digital/opus/issues/2137
milestone: https://github.com/twin-digital/opus/milestone/34
---

# Proposal

## Why

The agent changes code only with `writeScript` and `writeView`, which take the full text of the file. In the hands-on test, one wish took 446 s for a game of five scripts. Its 22 code changes sent the full file each time as output tokens (#1432). A tool that changes only the named text makes a small change cost a small output.

## What Changes

- New tools `editScript` and `editView` of the tool server. Each takes `target`, `name`, and `edits`, a list of `{ old, new }` pairs. Each `old` must occur exactly one time in the code. The tool applies the edits in order.
- An edit uses the same check and the same write path as `writeScript` and `writeView`: the same refusals, the same check, one input of the wish, the same rules of the sidecar and the stored wish, and the same stop when a hand edit occurs while the check runs.
- An edit of a file that the state does not have is refused. A new file needs a write.
- The system prompt and the guide topics name the edit tools. They tell the agent to use an edit for a small change and a write for a new file or a large change.
- The tools are for wishes. In the editor, a person already changes only a part of a file. No change to the editor.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/code-write`: adds `editScript` and `editView`, their refusals, and the shared write path.
- `wishem/agent/tool-server`: the tool list has `editScript` and `editView` after `writeView`.
- `wishem/agent/guide`: the system prompt and the topics name the edit tools and the rule of their use.

## Impact

- `@thrashplay/wishem-agent` (private): `src/tools/write-code.ts`, `src/tools/schemas.ts`, `src/mcp.ts`, `prompt/system.md`, `guide/script-api.md`, `guide/view-api.md`, `guide/sidecars.md`, `guide/workbench-and-product.md`, `README.md`, and their tests.
- `nodejs/wishem/docs/architecture/README.md`: the sentence of the tool server names the edit tools.
- `@thrashplay/wishem-workbench-app` (private): a new end-to-end test. Its agent serves the new tools.
- `@thrashplay/wishem-workbench-archive` (private): it ships the agent, so its agent serves the new tools.
- No new dependency. No change of the state, the hub, or the editor.
