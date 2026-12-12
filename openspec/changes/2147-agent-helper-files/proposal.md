---
issue: https://github.com/twin-digital/opus/issues/2147
milestone: https://github.com/twin-digital/opus/milestone/34
---

# Proposal

## Why

The agent cannot read, write, or remove a helper file of the scripts folder or of the views folder. So it repeats shared rules in each script (for example the test of two boxes that overlap), a large game gets more code, and one rule change touches many files. A person who breaks a helper file by hand sees no problem row with the name of that file.

## What Changes

- New agent tools `readHelper`, `writeHelper`, and `removeHelper` for a helper file of the scripts folder or of the views folder of a target.
- A new check of a helper file. It applies the rules of the check of a script or of a view, with no sidecar, no component type, no stored wish, and no default export.
- `writeHelper` checks the helper file, and then each script and each view that imports it, with the new text. With a problem, it writes nothing, and the result names each file with a problem.
- `removeHelper` is refused when a file of the folder imports the helper file. The result names each such file.
- `readHelper` gives the hand-edit warning, and `writeHelper` stops when a person changes the file during the check.
- The tool `query` lists the helper files of each folder and the files that import each one.
- The load error of a script names the helper file at fault, with its line.
- The Problems panel of the workbench shows a row for a failed reload of the scripts, with the file at fault. This covers a helper file that a person breaks or removes by hand.
- The guide topics `script-api` and `view-api` and the system prompt tell the agent when to use a helper file.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `wishem/agent/code-check`: the check of a helper file.
- `wishem/agent/code-write`: `writeHelper` and `removeHelper`, with undo, the change list, and the reload.
- `wishem/agent/tool-server`: `readHelper`, the helper list of `query`, and the system prompt.
- `wishem/agent/guide`: the text about helper files.
- `wishem/scripts/script-contract`: the load error names the helper file at fault.
- `wishem/workbench/problems-panel`: the row of a failed reload of the scripts.

## Impact

- `@thrashplay/wishem-agent`: checker (`src/check/`), tools (`src/tools/`), `src/mcp.ts`, `guide/`, `prompt/system.md`.
- `@thrashplay/wishem-scripts`: `src/read-sources.ts`.
- `@thrashplay/wishem-workbench-app`: `src/tools/problem-sources.ts` and the Problems panel source list. The panel uses its existing row; no new component or token.
- No new package and no new dependency between packages.
