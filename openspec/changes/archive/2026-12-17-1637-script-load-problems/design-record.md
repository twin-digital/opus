# Design record

This file holds the text that no implementer needs: the outline, the decisions that were not taken, and the open work in the same files.

## The outline

- Parts: a stop signal for the check of the product scripts in `construct-manager`; the source of the script load problems in `workbench-app` (the rows, the watch, one check at a time); the start script that starts with the problem; the browser test guide and the guide of the milestone.
- Seams: `checkProductScripts(folder, { signal })` (construct-manager to workbench-app); `ProblemList.set('scripts', rows)` of #1636 (D9 of #1636); the part `problems` (process to page, no new page code).
- Tasks: 1 the stop signal (construct-manager); 2 the source (workbench-app, needs 1); 3 the start script and the real-process tests, also `wishem workbench` (needs 2); 4 the browser test guide and the guides (needs 3).
- Size: 4 tasks, one change. No part can merge alone with a result that a person sees.
- Order: this change is applied after #1636 merges. It uses the part `problems`, the problem list, the panel, and the limits of #1636 (D9 and D10 of #1636) with no change.

## The decisions that were not taken

- A row from `reloadError` of the part `update` on the page. Rejected in D6: the source of the workbench process sees the same fault while the product runs, so a page row gives two rows for one fault.
- A check in the workbench process itself (an import of the scripts). Rejected: the spec `wishem/workbench/start` says that the process of the start script loads no script.
- A field `file` on `ScriptError` and on the `refused` message of the check child. Rejected: each `ScriptError` of the loader starts with `<file>: `, so the start script reads the name from the message with no change to `scripts` and to the protocol of the child.
- A terminal line after each check that a save starts. Rejected: a running product already prints `the scripts cannot be loaded again: ...`, and the panel is the place of the present state.
- A second check at the start, after the construct starts. Rejected: it prints a second `wishem: check:` line before `wishem: workbench at`, against the scenario "The script does not load a script".
- A wait for the check at the stop. Rejected: the stop then takes up to 5 seconds more. The signal of Task 1 ends the child at once.

## Open work in the same files

- #1636 (the problems panel) gives the part, the problem list, `problems: true` in `startWorkbench`, and the milestone guide `docs/milestones/manual-game-creation-r1.md`. Apply this change only after #1636 merges.
- #1638 (the problems of the product views) is planned at the same time. It adds page rows in `joinProblems` and can add a section to the same milestone guide. Keep the two sections apart.
- #1639 (the problems of the run) reads the part `update`. It must not add a row for `reloadError` (D6).
- #1642 (the code check) gives the line and the column of a syntax error. It can remove a `scripts` row that a code check row repeats, in `joinProblems` (D9 of #1636).
- #1603 (the script check skips a specifier that is not a string literal) is a fault of the code check of the agent, not of the load. This change does not touch it.
