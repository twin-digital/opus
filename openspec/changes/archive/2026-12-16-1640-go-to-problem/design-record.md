# Design record

This file holds the text that no implementer needs: the outline, the options that were not taken, and the open work in the same files.

## The outline

Written before the design text (rule 1 of "The size of a plan").

- Parts: the selectable rows of `Table` in `ui`; the map from a row to a place on the page (`problemPlace`) and the marks; the selection of the panel and its line; the go-to in the product panel (entity, component, field, asset) and the marks of the entity list; the go-to in the component type panel (the files of the tab `Code`, the marked line, a type with no entity); the browser test guide, the style guide, and the guide of the milestone.
- Seams: `TableProps.selection` (ui to the panel); `problemPlace` and `problemKey` (pure, used by the panel, the page, and the marks); `Reveal` (the page to `ProductTool` and to `ComponentTypeTool`); `Workbench.problems` (the start script to the e2e server).
- Tasks: 1 ui table (independent); 2 the place map and the marks (independent); 3 the panel selection and the page go-to (needs 1, 2); 4 the product panel (needs 2, 3); 5 the component type panel (needs 2, 3); 6 the browser guide, the style guide screenshots, and the docs (needs 3, 4, 5).
- Size: 6 tasks, no part that a person can use alone (the table rows without the go-to do nothing). One change.

## The options that were not taken

- **The mark of a thing for a short time** (Proposed in #1640). Rejected: a mark that leaves after a delay is hard to see for a slow reader and needs a timer in each test. The mark stays until the next go-to or until the person selects another entity (D6).
- **Focus moves to the thing after Enter.** Rejected: a person who walks through the rows with the arrow keys loses the table at each row. The focus stays on the row; the selection line names where the page went (D4). The thing is one Tab sequence away.
- **The copy action only on a row with no thing** (Proposed in #1640). Changed: each selected row with a file has `Copy location`. One rule is easier to learn and to test.
- **A `Copy` button in each row.** Rejected: 100 buttons in the Tab order, and Tab must leave the table in one step (criterion 7).
- **Role `table` with `aria-current` on the selected row.** Rejected: `aria-selected` and a row focus are the grid pattern; axe accepts `aria-selected` only in `grid`, `treegrid`, `listbox`, and `tablist`.
- **A process API that injects test rows** (a start option `fixedProblems`). Rejected: an option only for tests. `Workbench.problems` is the problem list that each later source of the workbench process also uses.
- **The mark of a field in the row `Fields` of the component type panel.** Not taken: #1649 changes that row (field edits). The row of a definition file opens the panel; the label of the row names the field.
- **The visual companion** for the look and feel. The autonomous flow decides it: the selected row and the focus ring copy the current item of the entity list (`border-s-2 border-accent`, the focus outline of `EntityList`); the line mark is `<mark>` with a border of the severity role; no new token.

## Open work in the same files

Each open change below is planned and not merged. Apply this change after #1636, #1639, and #1649 merge. #1637 and #1638 merge before it when they are ready. The task that touches a file of the list merges the code of the open change that merged first, and keeps its behavior.

- **#1636** (branch `1636-problems-panel`): `ui` `src/components/Table.tsx` and its test and `src/index.ts`; `workbench-app` `src/components/ProblemsPanel.tsx` and its test, `src/tools/problem-sources.ts`, `src/Page.tsx` and `src/Page.test.tsx`, `src/components/Dock.tsx`, `src/style-guide/sections/components/ProblemsSpecimens.tsx` and `TableSpecimens.tsx`, `tests/style-guide.spec.ts`, `tests/__screenshots__/components-{problems,tables}-{light,dark}.png`, `scripts/start.ts`, `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `README.md`; `docs/milestones/manual-game-creation-r1.md`, `docs/designer-guide.md`. This change needs all of #1636.
- **#1637** (branch `1637-script-load-problems`): `workbench-app` `scripts/start.ts` (the source of the key `scripts`), `docs/milestones/manual-game-creation-r1.md`, `README.md`. Its rows have the thing `script` (D3 of this change maps it).
- **#1638** (branch `1638-view-problems`): `workbench-app` `scripts/start.ts`, `src/Page.tsx`, `src/main.tsx`, `src/tools/problem-sources.ts` (`useProblems(port, pageLists)`), `ProblemsSpecimens.tsx`, the screenshots of the group `problems`, `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `README.md`, `docs/milestones/manual-game-creation-r1.md`, `docs/designer-guide.md`, `docs/architecture/README.md`. Its process rows of the key `views` have a file and no thing; D3 maps them to the code of the view.
- **#1639** (branch `1639-run-problems`): `workbench-app` `src/Page.tsx` (one stage link, `runRows`, `withRunFailure`), `src/Page.test.tsx`, `src/tools/problem-sources.ts`, `ProblemsSpecimens.tsx`, the screenshots of the group `problems`, `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `README.md`, the guide of the milestone, `docs/designer-guide.md`, `docs/architecture/README.md` and `render.mjs`. D2 of this change uses the one joined list of the page that #1639 gives to the panel and to the count.
- **#1649** (branch `1649-edit-component-types`): `workbench-app` `src/components/ComponentTypePanel.tsx`, `src/tools/ComponentTypeTool.tsx`, `src/tools/ProductTool.tsx`, `src/components/ProductPanel.tsx`, `src/Page.tsx`, `ComponentTypePanelSpecimens.tsx`; the spec `wishem/workbench/component-type-panel` (it modifies "The panel with a keyboard"; this change modifies the text of #1649 again); `README.md` (workbench-app), `nodejs/wishem/docs/designer-guide.md`, `playwright.config.ts`, `tests/style-guide.spec.ts`, `src/style-guide/sections/components/ProductPanelSpecimens.tsx`, `src/Page.test.tsx`, the screenshots of the groups `type-panel` and `product`, and the specs `wishem/workbench/product-panel` and `wishem/design-system/component-catalog` (both changes add requirements).
- **#1641** (not planned): filters and the sort header in `Table` and above `ProblemsPanel`. **#1642** (not planned): the rows of the code check, with the thing `script` or `view` and a line; D3 maps them. **#1667** (not planned): `New script` and `New view` in `ComponentTypePanel`. **#1654** (not planned): keys of the entity list in `EntityList.tsx`.

## Open bugs in the same files

- #1434 (two entities and nine assets with the same name): the go-to selects by ID, so the bug does not change it. The selection line uses the label of the row, not the name of the list.
- #1651 (the select Model offers Workbench): a go-to sets the select to `Product`. No other change.
