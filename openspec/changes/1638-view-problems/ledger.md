# Ledger

Plan of #1638. The branch is based on `origin/1636-problems-panel` (the plan of #1636, not built). Apply this change after #1636 merges.

## Decisions of the planner

- Ruling: two sources (D1). The process keeps the key `views` (refused files and transform errors); the page adds one page list (sidecar faults, missing component types, load failures, views that throw). Cost if wrong: a move of rows between `scripts/` and `src/`.
- Ruling: a middleware stops the overlay for the files of the product views (D3), not `hmr.overlay: false`. Reason: the error payload of a JSON file has no path, and criterion 7 keeps the overlay of the workbench files. Cost if wrong: one middleware.
- Ruling: criterion 2 of #1638 changes (D5). `collectViews` accepts a missing component type, so that case has no stage message; D7 gives its row, and a sidecar with no `props` gives the stage message.
- Ruling: the fixture is a copy of the sample product (D9), not a new product with two views.
- Ruling: the reload of `hotUpdate` after a failed save stays (design-record.md). The row of a view that throws leaves with or without #1626 (D6).
