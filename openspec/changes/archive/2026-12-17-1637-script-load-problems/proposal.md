---
issue: https://github.com/twin-digital/opus/issues/1637
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A product script with a syntax error stops the start of the workbench. The terminal shows the error, and no page starts (finding F5 of the review #1613). An editor that does not open a project with a syntax error cannot repair that error. A syntax error that a person saves while the product does not run shows nothing on the page until Run (finding F6). The owner asked on 2026-12-08 that the workbench starts when a script has a syntax error (marker issue #1634).

This change is applied after #1636 (the problems panel) merges. It uses the part `problems`, the problem list, and the limits of #1636 with no change.

## What Changes

- The start script of the workbench does not stop when the check of the product scripts fails. It prints the line of the problem as before, then the line `wishem: the workbench starts with this problem; the problems panel shows it`.
- The workbench process gives the problem of the check to the problem list, under the key `scripts`: one row of the source `script` and the severity `error`, with the file and the script when the message names them. No text of a row holds an absolute path.
- The workbench process checks the product scripts again when a file of the scripts folder changes, also while the product does not run. It runs one check at a time. A change during a check starts one more check after it. A check that passes removes the row.
- `checkProductScripts` of `construct-manager` gets a stop signal, so the stop of the workbench ends a check that runs.
- Run with a script that cannot be loaded gives the run state `Failed`, as before. `wishem start` and `wishem build` refuse such a product, as before. A fault of the workbench scripts (`--scripts`) still stops the start.
- `wishem workbench` gets the same start through `startWorkbench`.

## Capabilities

### New Capabilities

- `wishem/workbench/script-problems`: the problems of the load of the product scripts in the problems panel: the key, the rows, the check after a change, and the order of the checks.

### Modified Capabilities

- `wishem/workbench/start`: the start continues when the product scripts are not correct, cannot be loaded, or the check does not end.
- `wishem/workbench/construct-manager`: a check of the product scripts can be stopped.

## Impact

- Packages: `construct-manager` (the signal), `workbench-app` (the source and the start script), `@thrashplay/wishem` (`wishem workbench`: its test of a script that cannot be loaded). `command` (`wishem start`, `wishem build`) does not change.
- Bug #1647 (the restart message at Ctrl+C) touches the same stop path; this change does not change it.
- No new process, store, or package. One more short child process runs for each burst of saves in the product scripts folder.
