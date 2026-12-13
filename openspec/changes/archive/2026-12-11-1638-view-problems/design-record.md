# Design record

This file holds the text that no implementer needs: the outline, the reasons for the size of the change, the decisions that were not taken, and the open work in the same files.

## The outline

- Parts: the process source of the views (refused files and files that the page server cannot transform) and the filter of the error overlay; the page source of the views (a sidecar that is not correct, a component type that does not exist, a view file that cannot be loaded, a view that throws); the browser test guide, the specimen, and the guides.
- Seams: `ProblemList.set('views', rows)` of #1636 (process to part); `joinProblems(part, pageLists)` and `useProblems(port, pageLists)` of #1636 (page); the list `/@wishem/product-views.json` (a new member `failed`); `ProductViews.problems`; the failure list of the view guard.
- Tasks: 1 the process source in `scripts/` (needs #1636); 2 the page source in `src/` (needs #1636, independent of Task 1); 3 the browser test guide, the specimen, and the docs (needs 1 and 2).
- Size: 3 tasks, one package (`workbench-app`). No part can merge alone with a use: each criterion of #1638 needs the panel of #1636.

## The decisions that were not taken

- All problems of the views in the process. Rejected: only the page imports the modules, so only the page knows a default export that is not a function, a view that throws, and an import that fails at run time.
- All problems of the views on the page. Rejected: the page does not see a refused file, and the page knows no line and no column of a transform error. The rows must stay after a reload with no draw.
- `hmr.overlay: false` for each workbench with product views. Rejected: criterion 7 keeps the overlay for the files of the workbench itself.
- A failure list that keeps a failure after its boundary unmounts. Rejected: the list is the present state, and a view that is not on the stage does not fail now.
- A new fixture product with two views (the text of #1638). Rejected: a copy of the sample product already runs on the stage with three real views and scripts. A new product needs its own scripts and a generator run, and gives no other coverage.
- Keep the last picture after a save with a transform error (no reload). Rejected for this change: the reload rule of `viewsListPlugin` is tested, and a repair after a page load with a failed file needs a reload in each case.

## Open work in the same files

- #1636 (the plan of this change depends on it) adds `Construct.problems`, `joinProblems`, `useProblems`, the dock, the fixture `tests/fixtures/problems/`, the guide `docs/milestones/manual-game-creation-r1.md`, and the specimens of the group `problems`. Apply this change after #1636 merges. Read the merged code first: when a name of D9 of #1636 changed, use the merged name.
- #1626 (branch `1626-view-reload`) changes `src/main.tsx`, `src/hot.ts`, and `src/tools/product-views.ts`: it removes `ProductViews.urls` and the set `thrown`, and the page draws a repaired view through React Fast Refresh with no reload. When #1626 merged first, keep its code and add this change to it. D6 works with and without #1626.
- #1637 (script load problems, planned at the same time) changes `scripts/start.ts` near `checkScripts`, and adds the key `scripts`. It uses no file of the views. When it merged first, keep both keys and both rows in the docs.
- Open `Bug` issues on the same behavior: #1635 (a product view draws outside the stage) changes the layout of the stage, not the rows; this change does nothing for it. #1628 (a project view that throws on the first load) is about the workbench views, which this change does not touch. #1627 (the built page and the three-renderers page) is out of scope.
- #1639 (run problems) adds a second page list to `useProblems`. The order of the page lists is not a contract: the panel orders the rows.
