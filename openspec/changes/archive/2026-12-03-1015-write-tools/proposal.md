---
issue: https://github.com/twin-digital/opus/issues/1015
milestone: https://github.com/twin-digital/opus/milestone/25
---

# Proposal

## Why

The agent can read and check a script or a view, but it cannot write one (#870, "The tools"). #1013 put the code in the state, and #1014 added the check. This change adds the tools that write code, so the changes of a wish to code are inputs of the wish, and one undo removes them.

## What Changes

- **writeScript and writeView.** Each tool takes `target`, `name`, `code`, and an optional `sidecar`. It checks the code against the state. Code that does not pass the check is not written, and the result gives the problems. Code that passes is one `<part>/set-files` input with the code file and the sidecar, with the wish as its source. The sidecar that the tool writes always has a prop map: from the argument, from the sidecar of the state, or from the check.
- **Refusals.** The tools refuse a view of the installed workbench (its views folder is only read), a name that differs only in case from a script or a view of the state, a path whose file is on the disk but is not in the state (the text tells the designer to remove or rename the file), a helper file (a code file with no sidecar), and a write whose file a hand edit changed while the check ran. They send no input for a refusal.
- **Reads from the state.** `readScript`, `readView`, and `query` read the code of the state, not the files. `checkScript` and `checkView` also check against the state, with the same sidecar as a write, so a check and a write of the same code give the same result. `readScript` and `readView` say when the last change of the code was a hand edit, with a warning.
- **The guide and the system prompt** name the tools that write code, and tell the agent to read the code first and keep each hand edit.
- **The joined test guide.** A write, a reload, a hand edit, an undo by a rewind, and a restart, with real processes.
- **Not in this change.** An editor for code in the workbench. A tool that removes or renames a script or a view. The agent subsystem and its undo control (#876, #877). The generated files of the product scripts and views (#733, #859).

## Capabilities

### New Capabilities

- `wishem/agent/code-write`: The tools `writeScript` and `writeView`: their arguments, the check before the write, the input, the sidecar, the refusals, and the results.

### Modified Capabilities

- `wishem/agent/tool-server`: The list of the tools has `writeScript` and `writeView`. `readScript`, `readView`, and `query` read the code of the state, and give the warning of a hand edit.
- `wishem/agent/code-check`: `checkScript` and `checkView` use the sidecar and the files of the state.
- `wishem/agent/guide`: The topics and the system prompt name the tools that write code.
- `wishem/workbench/start`: The tool server gets the views folder of the workbench as only read when the workbench does not write its views.
- `wishem/workbench/code-state`: One undo of a wish restores the code that its tools wrote, also after a hand edit and a restart.

## Impact

- Packages: `agent` (the tools), `workbench-app` (the option of the tool server, the tests of the guide), and the dependent `workbench-archive`.
- No new package, process, port, or dependency. No change of the C4 levels: the tool server already sends inputs to the workbench construct, and the code storage writes the files.
- #901 (PR #1187) is on `main` and merged into the branch. `design.md` "Open work in the same files" gives the places where both meet.
- Documents: the READMEs of `agent` and `workbench-app`, `docs/architecture/README.md` and `render.mjs` (text only), `docs/designer-guide.md`, `docs/glossary.md`.
