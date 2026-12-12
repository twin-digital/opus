# Ledger

Plan of #1638. The branch is based on `origin/1636-problems-panel` (the plan of #1636, not built). Apply this change after #1636 merges.

## Decisions of the planner

- Ruling: two sources (D1). The process keeps the key `views` (refused files and transform errors); the page adds one page list (sidecar faults, missing component types, load failures, views that throw). Cost if wrong: a move of rows between `scripts/` and `src/`.
- Ruling: a middleware stops the overlay for the files of the product views (D3), not `hmr.overlay: false`. Reason: the error payload of a JSON file has no path, and criterion 7 keeps the overlay of the workbench files. Cost if wrong: one middleware.
- Ruling: criterion 2 of #1638 changes (D5). `collectViews` accepts a missing component type, so that case has no stage message; D7 gives its row, and a sidecar with no `props` gives the stage message.
- Ruling: the fixture is a copy of the sample product (D9), not a new product with two views.
- Ruling: the reload of `hotUpdate` after a failed save stays (design-record.md). The row of a view that throws leaves with or without #1626 (D6).
- Ruling: R1 of the plan review: a product view file whose import failed reloads the page at `vite:afterUpdate` (`ProductViews.loadFailed`, D5). This reload stays when #1626 merges.
- Ruling: R2 of the plan review: the middleware of D3 handles a request as the `transformMiddleware` of Vite does, and answers `500` only for a transform error.
- Ruling: R3 of the plan review: the stage delta has a MODIFIED delta of "The React views of the product follow their files".
- Ruling: R4 of the plan review: the dependents of `@thrashplay/wishem-workbench-app` are `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check` (all private). `@thrashplay/wishem-command` is not a dependent.
- Ruling: R5 of the plan review: each scan invalidates the folder before its transforms (option `invalidate`, D2).
- Ruling: R6 of the plan review: the scan covers each file that `isCodeFileName('views', name)` accepts and that is not a test file. The requirement of `view-problems` names the same files.
- Ruling: R7 of the plan review: the corrections (a) to (d) of M4 are in D7, D5, D4, and step 1 of the test guide.
- Ruling: R8 of the follow-up rulings of the plan review: the last clause of the MODIFIED requirement of R3 is "the problems panel SHALL show the process row of the sidecar", within the limit of 500 characters of OpenSpec. The meaning of R3 does not change.

## Apply progress

Worktree `.claude/worktrees/1638-apply`, branch `1638-apply`, from `origin/main` (d044b712d). #1636 is merged (core/src/problems.ts exists).

| Task | State                            |
| ---- | -------------------------------- |
| 1    | done (review: 1 Minor, deferred) |
| 2    | not started                      |
| 3    | not started                      |

Ruling: guide step 3 filter is -t "productViewsMiddleware" (the describe name; -t is case-sensitive).
