---
issue: https://github.com/twin-digital/opus/issues/2148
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
- The tools are for wishes. In the editor, a person already changes only a part of a file, so a person needs no tool, and no change to the editor is needed (owner rule: plan each feature for wishes and for work by hand). A hand edit stays because the edit works on the text that the state has at the call: a hand edit outside `old` stays, a hand edit that changes `old` gives a refusal that writes nothing, and a hand edit while the check runs stops the write.

## Acceptance criteria of #2148

| Criterion                                                                                                                         | Where the plan covers it                                                                                                                     |
| --------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| 1 One call for each part, with no other line                                                                                      | spec `code-write`, "One edit of a script", "Two edits in order"; test 1.2                                                                    |
| 2 The check runs on the complete result, no write on a problem                                                                    | spec `code-write`, "Edited code that does not pass the check"; D1                                                                            |
| 3 A text that is not in the file, or in it more than one time, is refused                                                         | spec `code-write`, the requirement "An edit that does not name one part of the code is refused"                                              |
| 4 Each line outside the part stays; a test has a hand edit                                                                        | spec `code-write`, "A hand edit outside the edit stays"; tests 1.2 and 2.3                                                                   |
| 5 Sidecar, stored wish, status follow `writeScript`                                                                               | spec `code-write`, "A stored wish of the agent"; D1 (one write path)                                                                         |
| 6 A change of a person after the last read                                                                                        | spec `code-write`, "A hand edit outside the edit stays", "A hand edit inside the text of old", "A hand edit while the check runs"; tests 1.2 |
| 7 Undo and the change list                                                                                                        | spec `code-write`, "An edit is one change of the wish"; test 3.1                                                                             |
| 8 Prompt and guide; a test with the scripted adapter                                                                              | spec `guide`; tests 2.1 and 3.1                                                                                                              |
| 9 Input under 1 KB for one line in 300 lines                                                                                      | spec `code-write`, "A small edit has a small call"; test 1.2                                                                                 |
| 10 Time of one wish with and without the tool, posted on #1432 (moved to #1432 part A: the credentials of the real model stalled) | design, "The measurement"                                                                                                                    |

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
- `@thrashplay/wishem-docs-check` (private) and `@thrashplay/wishem-three-renderers` (private): they depend on the agent, so their tool server serves the new tools.
- No new dependency. No change of the state, the hub, or the editor.
