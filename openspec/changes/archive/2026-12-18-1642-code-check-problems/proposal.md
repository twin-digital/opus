---
issue: https://github.com/twin-digital/opus/issues/1642
milestone: https://github.com/twin-digital/opus/milestone/43
---

# Proposal

## Why

A syntax error or a type error in a product script or a product view has no line in the problems panel (finding F6 of the review #1613). The loader (#1637) gives one row with no line. The page server (#1638) gives no type errors. Only the agent uses the code check (`createCodeChecker`), which gives the file, the line, the column, and the code of TypeScript for each problem. A file that a person writes by hand gets no check. The owner asked on 2026-12-08 for the code check as a source of the problems panel (marker issue #1634).

#1636, #1637, and #1638 are merged. This change uses the part `problems`, the problem list, its limits, the row things, and the go-to of #1640 with no change.

## What Changes

- The workbench process checks each script and each view of the product with the code check, one file at a time, after the page server starts. The check does not delay the page.
- The rows of the check go to the problem list under one key, `check`. Each problem of the check is a row of the severity `error`, with the source `script` or `view`, the file, the line, the column, the code of TypeScript in the message, and the thing of the script or the view. A warning of the check is a row of the severity `warning`.
- A file with more than 50 problems gives 50 rows and one row of the severity `message` with the number of the other ones.
- A check that reaches a limit or fails gives one row of the severity `message` for its file. The other files are checked.
- While the first check of all the files runs, the panel shows the row `The code check of the scripts and the views runs.`.
- After a change of a code file, the workbench process checks that file again. After a change of a sidecar or of a helper file, it checks each file of that folder. After a change of the definitions or of the installed packages of the product, it checks each file. The rows of a file leave in 10 seconds after its repair, with no restart.
- The panel shows one row for one syntax error: when the loader or the page server and the check report the syntax error of the same file, the panel hides the row with less detail and keeps the row of the check, with the line.
- The agent tools `checkScript` and `checkView` do not change. In `agent`, the code check of a view answers an asset of `texts` (for example a CSS file) as a file, as it does for a file on the disk.

## Capabilities

### New Capabilities

- `wishem/workbench/code-check-problems`: the problems of the code check of the product scripts and views in the problem list: the key, the rows, the limits, the first check, the check after a change, and the stop.

### Modified Capabilities

- `wishem/workbench/problems-panel`: the panel shows one row for a syntax error that the check and the loader or the page server report.
- `wishem/workbench/start`: the start script starts the code check of the product after the page server.

## Impact

- Packages: `agent` (the code check reads an asset of `texts` as a file), `workbench-app` (the source, the start script, the panel), `@thrashplay/wishem` (`wishem workbench` gets the check through `startWorkbench`, with no code change).
- One more code check process: the workbench process starts its own code checker for this source. The checker ends its process after 60 seconds with no check.
- Docs: the architecture document (the start script starts the code check process), the README of `workbench-app`, `nodejs/wishem/CLAUDE.md`, and the test guide of the milestone.
- Bug #2614 (`start.bad-model.guide.test.ts`) uses the start script. This change does not correct it. The check does not run while the product model is not loaded, so that test gets no extra load before its repair.
- Bug #1647 (Ctrl+C reaches the child processes of the same process group) also reaches the code check process. This change does not correct it. The source drops each result after the stop starts.
- Bugs #2348 and #2321 (time-outs of `project.guide.test.ts` of `@thrashplay/wishem`) use `wishem workbench`. The check adds one code check process after the page. This change does not correct them; the final review names them on a failure.
