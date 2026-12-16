# Design record

This file holds the text that no implementer needs: the outline, the options that were not taken, the open work in the same files, and the apply order.

## The outline

Written before the design text (rule 1 of "The size of a plan").

- Parts: the toggle button and the sort header of `Table` in `ui`; the pure filter and sort of the rows (`problem-view.ts`) in `workbench-app`; the filter bar, the shown line, the empty state of the filters, and the state of the page; the browser test guide, the style guide, and the guide of the milestone.
- Seams: `ToggleButton` and `TableProps.sort` (ui to the panel); `ProblemView`, `viewProblems`, `nextSort`, and `entityScope` (pure, used by the panel and the page); `ProblemsPanelProps.view`, `onView`, and `scope` (the page to the panel).
- Tasks: 1 ui toggle button and sort header (independent); 2 the filter and the sort functions (independent); 3 the filter bar in the panel and the state of the page (needs 1, 2); 4 the browser guide and the docs (needs 3).
- Size: 4 tasks. The `ui` part alone gives a person nothing. One change.

## The options that were not taken

- **A third click on a header that gives the fixed order again.** Not taken: the fixed order of #1636 is the order of the column `Severity`, ascending, with ties in the fixed order. So the start state is that sort, and a click on `Severity` gives it again. One rule (a click turns the order) is easier to learn.
- **Sort and filter inside `Table`.** Rejected: the table shows the rows that the caller gives (requirement "The table" of #1636). The rules of the order belong to the problems, not to the table.
- **Checkboxes for the severities.** Rejected: the issue and the IDE panels use buttons with a count. A toggle button (`aria-pressed`) is one control type for the four filters.
- **Counts of the severity buttons that follow the text filter.** Rejected: the count of a button then changes while a person types, and criterion 1 gives the counts of the list.
- **The selection of a row stays while a filter hides the row.** Rejected: the line below the table (#1640) then names a row that the person cannot see.
- **The filters in the state of the dock or of the panel.** Rejected: the page keeps them, so a remount of the panel (a new link) does not lose them. A reload gives the start values, as the issue asks.
- **The visual companion** for the look and feel. The autonomous flow decides it: the toggle button uses the border and the surface of the selected row of #1640 (`border-accent`, `bg-ground`); the sort arrow is a text glyph; no new token.

## Open work in the same files

Each open change below is planned and not merged.

- **#1636** (branch `1636-problems-panel`, the base of this branch): `ui` `src/components/Table.tsx`, its test, `src/index.ts`, `README.md`; `workbench-app` `src/components/ProblemsPanel.tsx` and its test, `src/components/problem-order.ts` (`countProblems`), `src/Page.tsx`, `src/Page.test.tsx`, `src/style-guide/sections/components/ProblemsSpecimens.tsx`, `TableSpecimens.tsx`, `tests/style-guide.spec.ts`, `tests/__screenshots__/components-{problems,tables}-{light,dark}.png`, `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `README.md`; `docs/milestones/manual-game-creation-r1.md`, `docs/designer-guide.md`. The spec `wishem/workbench/problems-panel` comes from it.
- **#1640** (branch `1640-go-to-problem`): `ui` `Table.tsx` and its test (`selection`, `role='grid'`), `index.ts`, `README.md`, `TableSpecimens.tsx`, the screenshots of the group `tables`; `workbench-app` `ProblemsPanel.tsx` and its test (`onGoTo`, the selected key, the line below the table), `Page.tsx` and `Page.test.tsx` (the one list of D2, `goTo`), `ProblemsSpecimens.tsx`, the screenshots of the group `problems`, `scripts/e2e-server.ts` (the mode `--problem-selection`), `tests/e2e-urls.ts`, `playwright.config.ts`, `README.md`, the guide of the milestone, `docs/designer-guide.md`. This change uses `problemPlace`, `problemKey`, `PlaceParts`, and the setup of the mode `--problem-selection`. It changes step 9 of `tests/problem-selection.guide.spec.ts` and of the section of #1640 in the guide of the milestone.
- **#1637** (branch `1637-script-load-problems`): the guide of the milestone.
- **#1638** (branch `1638-view-problems`): `Page.tsx`, `src/tools/problem-sources.ts`, `ProblemsSpecimens.tsx`, the screenshots of the group `problems`, the guide of the milestone.
- **#1639** (branch `1639-run-problems`): `Page.tsx`, `problem-sources.ts`, `ProblemsSpecimens.tsx`, the screenshots of the group `problems`, the guide of the milestone. It consumes `countProblems`; this change adds `messages` to its result and keeps `errors` and `warnings`.
- **#1649** (branch `1649-edit-component-types`): `Page.tsx`, the guide of the milestone.
- **#1642** (not planned): the rows of the code check. Its rows use the thing `script` or `view`; the entity filter of D4 takes them.

## The apply order

#1636, then #1639 and #1649 (which #1640 needs), then #1640, then this change. #1637 and #1638 merge before this change when they are ready. When a change of the list merged first, the task that edits one of its files merges its code and keeps its behavior.
