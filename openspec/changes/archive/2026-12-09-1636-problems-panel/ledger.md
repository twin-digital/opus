# Ledger

Plan of #1636.

## Decisions of the planner

- Ruling: the list is a part of the workbench hub (D1), and the problem list writes it again after each rewind (D3). Cost if wrong: a change of the transport in `core` and on the page.
- Ruling: one change for the process part and the panel (design-record.md, "The outline"). Cost if wrong: one more final review.
- Ruling: the asset files and the byte files are not a source in this change (D11). The finisher creates the follow-up issue of "Follow-up".
- Ruling: R9 of the plan review of #1637: `wishem workbench` is in `@thrashplay/wishem`, not in `@thrashplay/wishem-command`. design.md "Package Impact", proposal.md "Impact", and task 4.5 name `@thrashplay/wishem`. No change of design, specification, or scope.
- Ruling: R4 of the plan review of #1638: the dependents of `@thrashplay/wishem-workbench-app` are `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` (all private). `@thrashplay/wishem-command` is not a dependent. This ruling replaces the Do of the M7 ruling (R9) of the plan review of #1636. design.md "Package Impact" and task 4.5 name the three packages. No change of design, specification, or scope.
- Ruling: R9 of the follow-up rulings of the plan review of #1638: proposal.md "Impact" names `@thrashplay/wishem-three-renderers` and `@thrashplay/wishem-docs-check`. Text only; no change of design or scope.
- Ruling: R1 of the code review of PR #1674: the guide of the milestone exists after #1635. Task 5 adds the section `The problems panel` to it, and keeps one section `What you need` and one README row. Text only; no change of design or scope.

## Task log

- T1 done (commit 73680f19d). Review: Findings 0. Triage: T1 has none.
- Triage line, T1: the part refuses unknown members, a `file` that is empty, `.`, `..`, with `\` or a drive letter; the message row of a refused key takes the `source` of the first problem, else `run`; a definition field with no ID gives a `component-type` thing with no `field`. The plan is silent on these points. The review found no conflict with a spec.
- T2 done (commit b023de86f). Review: 0 Critical, 0 Important, 4 Minor, all deferred in triage.md. Choices of the implementer where the plan is silent: see .superpowers/T2-implementer.md (the review agrees with five of six; the sixth is T2-M1).
- T3 done (commit 5079966a5). Review: 0 Critical, 0 Important, 3 Minor (M1, M2 fixed as text, M3 about the report). Choices of the implementer where the plan is silent: Table gives the region and the table the same label as name; a missing cell renders an empty td; with `panels` the panel id is `<base>-panel-<itemId>`, with none it keeps `<base>-panel` and `aria-controls` stays on the selected tab; the specimen "Tabs, content after a label" uses `panels` with a TextInput and a `Problems` tab with badges; the Table specimens have the labels "Sample table...", in one column; the Playwright describe is `tables specimens`. No conflict with a spec was found.
- T4 done (commits 8016a6d04 to 5fb047b0b; fixes 8bb25ee4a, 014970157). Review: T4-I1, T4-I2 Important, fixed; re-review closed T4-I1 and found T4-I2; T4-I2 fix (a test expectation) has no re-review. Open: `src/call-tools.guide.test.ts` of workbench-app fails only in a worktree whose path holds the word `problem` (it greps the start output for /problem|error/i); it passes in CI paths. Choices where the plan is silent: see .superpowers/T4-implementer.md (ProblemsPanel min width 56rem, WishDock min-h-8, Dock child-selector variants, architecture card, Line column).
- Triage line, T4: the design says p-4 and 40rem for the Dock and the table; the code has pt-2 pb-3 and 56rem to fit the 320 px dock. The finisher decides whether to change design.md.
- T4 re-review of T4-I2 (014970157): Findings 0, closed (.superpowers/T4-rereview2.txt; read only, no Playwright run).
- T5 not started: it needs `test:ui` runs (steps 5.1 and 5.2) and Playwright for the guide steps; the brief of this sublead does not name it as the agent with the one UI test run (R-005). Stop: blocked task.
- T5 done (commits a36c8285d, 82c15cebb, 32c7f8360). Review: T5-I1 Important (evidence of the load runs), fixed with two new load runs (evidence only, no re-review); 3 Minor deferred. Runs of `problems`: failing run first, 3 plain (3.5s) and 2 under load (3.8s, 3.7s), all passed. Guide steps done in the browser (.superpowers/T5-guide-run.txt). Results that differ from the plan: start line `product: 2 component types, 2 entities`; type `money` gives 2 error rows and `2 errors`; the warning is at `definitions/health.json` 3:12. Choices: see .superpowers/T5-implementer.md. Open: `call-tools.guide.test.ts` (path with `problem`). All tasks done.
