# Tasks

Write each test first and show the failing run. A task with real processes or a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Before a task edits a file of "Open work in the same files" (design-record.md), merge the code of each open change that merged first, and keep its behavior. Report each finding outside the task and do not correct it.

## Task 1: Selectable rows of the table in ui

Read: design.md D1, "Interfaces", "Step 2: the rows with a keyboard"; spec `wishem/design-system/component-catalog` "The table with selectable rows", "The look of a selectable row"

Files: `ui`: `src/components/Table.tsx`, `src/components/Table.test.tsx`, `src/index.ts`, `src/index.test.ts` (the export `TableSelection`), `README.md` (`selection` of `Table`); `workbench-app`: `src/style-guide/sections/components/TableSpecimens.tsx` (the specimen "Table, selectable"), `tests/style-guide.spec.ts` (a test that presses Tab and Down in the specimen and checks the focused row), `tests/__screenshots__/components-tables-{light,dark}.png`; `.changeset/1640-01-ui-table-selection.md`, `.changeset/1640-01-workbench-app-table-specimen.md`
Interfaces: produces `TableSelection` and `TableProps.selection` (Task 3 consumes them).

- [x] 1.1 Write the new cases of `Table.test.tsx` first: with `selection`, the role `grid` and `aria-readonly`; `aria-selected` of each row; one row with `tabIndex` 0 (the focused, else the selected, else the first); Up, Down, Home, End move the focus and do not call `onActivate`; Enter, Space, and a click call it with the key; a drag that selects text does not; Left and Right change `scrollLeft` of the region; the region has no `tabIndex`; step 2 of the test guide; with no `selection`, each test of #1636 passes with no change. Show the failing run, then change `Table`.
- [x] 1.2 Add the specimen "Table, selectable" (one selected row; a second row that the test focuses with the keyboard for the screenshot). Run `test:ui --project=style-guide --grep "tables"` (axe and behavior, light and dark; a local run compares no screenshot). Then take the new baselines of the group `tables` from the failed CI run of the pull request with `node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs <run-id>`, look at each image, and commit it.
- [x] 1.3 Update the README. Add two changesets: a minor of `@thrashplay/wishem-ui` (the selectable rows), and a patch of `@thrashplay/wishem-workbench-app` (the specimen). Run build, typecheck, lint, and test of `@thrashplay/wishem-ui`, and typecheck of `@thrashplay/wishem-workbench-app`.

## Task 2: The place of a row and the marks

Read: design.md D3, D9, "Interfaces", "Examples", "Step 1: the place of each kind of row"; spec `wishem/workbench/problem-navigation` "A code line goes to the code", "A thing goes to its place", "A code file with no thing goes to the code", "Other rows have no place", "A thing with a problem shows a mark", "The line below the table", "The line for a row that is gone or has no place"

Files: `workbench-app`: `src/components/problem-place.ts` (new), `src/components/problem-place.test.ts` (new), `src/components/reveal.ts` (new, the type `Reveal`); `.changeset/1640-02-workbench-app-problem-place.md`
Interfaces: produces `problemPlace`, `problemKey`, `codeFiles`, `problemMarks`, `ProblemPlace`, `PlaceResult`, `PlaceParts`, `MarkSeverity`, and `Reveal` (Tasks 3, 4, and 5 consume them).

- [x] 2.1 Write `problem-place.test.ts` first: each rule of D3 in its order, with a row that two rules match (a run fault with a line and a component thing gives the code; with no line, the entity); each kind of thing; each `gone` text (an entity, an asset, a type, a code file) and `none`; a sidecar that is not JSON and a sidecar with no `componentType`; a `run` row with line 3 of `scripts/Count.ts` and a component thing, whose sidecar is not JSON, gives the entity place; a code path of each source; `problemKey` of two rows that differ only in the thing; `codeFiles` (the order of D8, a missing file left out, a view of another type left out); `problemMarks` (an error beats a warning, a message gives no mark, an entity from each kind of thing with `entity`, a type from a code place only). Show the failing run, then write the module.
- [x] 2.2 Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and the test file with `heavy.mjs`.

## Task 3: The selection of the panel and the go-to of the page

Read: design.md D2, D4, D5, D7, D8, "Interfaces", "The flow", "Failure modes", "UI"; spec `wishem/workbench/problem-navigation` "A row goes to its thing", "The line below the table", "The line for a row that is gone or has no place", "Copy location", "The rows with a keyboard"

Files: `workbench-app`: `src/components/ProblemsPanel.tsx` and its test (`onGoTo`, `initialSelected`, the selected key, the line below the table, `Copy location`), `src/Page.tsx` and `src/Page.test.tsx` (the one list of D2 given to the dock, `ProductTool`, and `ComponentTypeTool`; `goTo`; `reveal`; the origin `problem` of `OpenType` and the focus after a close), `src/style-guide/sections/components/ProblemsSpecimens.tsx` (the three specimens "Problems, selected row …"), `tests/__screenshots__/components-problems-{light,dark}.png`; `.changeset/1640-03-workbench-app-problem-selection.md`
Interfaces: consumes `TableSelection` of Task 1 and `problemPlace`, `problemKey`, `Reveal` of Task 2. Produces `ProblemsPanelProps.onGoTo` and the props `problems` and `reveal` that `Page` gives to `ProductTool` and `ComponentTypeTool` (Tasks 4 and 5 read them).

- [x] 3.1 Write the tests of `ProblemsPanel` first: a click selects the row and calls `onGoTo` once; each text of the table of D4; `Copy location` with a line, with no line, and with a clipboard that rejects (a fake `navigator.clipboard`); no button for a row with no file; the selection stays on a new list with the same key and leaves when the key leaves; the focus stays on the row after Enter; with no `onGoTo`, the panel of #1636. Show the failing run, then write the code.
- [x] 3.2 Write the tests of `Page` first: `goTo` of an entity place closes an open type panel with no focus move and gives `reveal` with a new `n`; a type place opens the panel with the origin `problem`; a close focuses the entity list for the origin `problem`, the button of the component for `component`, and `New component type` for `new` (one case for each origin); the dock, `ProductTool`, and `ComponentTypeTool` get the same list object. Show the failing run, then write the code.
- [x] 3.3 Add the three specimens, run `test:ui --project=style-guide --grep "problems"`. Then take the new baselines of the group `problems` from the failed CI run of the pull request with `node nodejs/wishem/docs/flow-scripts/ci-baselines.mjs <run-id>`, look at each image, and commit it.
- [x] 3.4 Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The go-to in the product panel and the marks of the entity list

Read: design.md D6, D7, D9, "Interfaces", "UI"; spec `wishem/workbench/problem-navigation` "A go-to marks its target", "A thing with a problem shows a mark"; spec `wishem/workbench/product-panel` (all); spec `wishem/design-system/component-catalog` "The marks of a problem"

Files: `workbench-app`: `src/tools/ProductTool.tsx` and `src/tools/ProductTool.test.tsx` (`problems`, `reveal`: the select Model, the entity, the target, the end of the mark), `src/components/ProductPanel.tsx` and its test (the target, the marks of the items), `src/components/EntityInspector.tsx` and its test (`data-component`, `data-field`, `data-problem-mark`, the scroll), `src/components/EntityList.tsx` and its test (`problem`), `src/components/AssetList.tsx` and its test (`revealed`, `data-asset`), `src/style-guide/sections/components/ProductPanelSpecimens.tsx` ("Entity list, problem marks", "Inspector, marked field"), `tests/__screenshots__/components-product-{light,dark}.png`, `README.md` (the section "The problems panel": a row goes to its thing; the marks); `.changeset/1640-04-workbench-app-product-go-to.md`
Interfaces: consumes `Reveal`, `problemMarks`, `PlaceParts` of Task 2 and the props of Task 3.

- [x] 4.1 Write the tests first: a reveal of a field on the workbench model sets `Product`, selects the entity, and marks the field row (a fake `scrollIntoView` records the call); a second reveal of another field moves the mark (the restored state differs, see "Rules of the tests"); a selection of another entity and a change of the select Model remove the mark; a reveal of an asset beyond `LIST_LIMIT` shows all and marks it; the badge `Error` and `Warning` of an item, before `Script error`, in the accessible name; no badge for a message. Show the failing run, then write the code.
- [x] 4.2 Add the specimens, update the screenshots of the group `product`, look at each image, and run `test:ui --project=style-guide --grep "product"`.
- [x] 4.3 Update the README. Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 5: The tab Code shows each file of the type and the marked line

Read: design.md D6, D8, D9, "Interfaces", "UI"; spec `wishem/workbench/component-type-panel` (all); spec `wishem/design-system/component-catalog` "The marks of a problem"

Files: `workbench-app`: `src/components/ComponentTypePanel.tsx` and its test (`files`, `file`, `onFile`, the select `File`, the line numbers, `markedLine`, `codeMark` in `after` of the tab `Code`), `src/tools/ComponentTypeTool.tsx` and `src/tools/ComponentTypeTool.test.tsx` (`codeFiles`, `reveal`: the tab, the file, the line, no focus of the heading; `problems`: `codeMark`), `src/style-guide/sections/components/ComponentTypePanelSpecimens.tsx` ("Code, marked line", "Code, line not in the file", "Code, files of a type"), `tests/__screenshots__/components-type-panel-{light,dark}.png`, `tests/type-panel.guide.spec.ts` (when a test reads the code region of `main`), `README.md` ("The component type panel": the files of the tab `Code`); `.changeset/1640-05-workbench-app-code-tab.md`
Interfaces: consumes `codeFiles`, `problemMarks`, `Reveal` of Task 2 and the props of Task 3.

When #1649 is not merged at the apply, stop and ask for a ruling. The MODIFIED text of "The panel with a keyboard" is the text of #1649 plus the go-to exception.

- [x] 5.1 Write the tests first: the files of `codeFiles` in the select, and no select for one file; the first file at the open; the text of a view file; the line numbers are `aria-hidden`; a reveal of line 3 selects the tab `Code`, the file, and marks line 3 (`mark`, the text `Line 3: …`), and the heading does not take the focus; a line after the end gives `Line 40 is not in the file now.`; a new text keeps the mark; a second reveal of another line moves the mark; the badge on the tab `Code`; each scenario of "The tab Code shows the read-only code" that exists passes. Show the failing run, then write the code.
- [x] 5.2 Add the specimens, update the screenshots of the group `type-panel`, look at each image, and run `test:ui --project=style-guide --grep "type-panel"` and `test:ui --project=type-panel`.
- [x] 5.3 Update the README. Add the changeset (patch of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 6: The go-to in the browser and the guides

Read: design.md D10, "Rules of the tests", "Step 3: the go-to in the browser", "Step 4: the style guide"; spec `wishem/workbench/problem-navigation` (all)

Files: `workbench-app`: `scripts/start.ts` (`Workbench.problems`), `src/start.test.ts` (the workbench gives its list), `tests/fixtures/problem-selection/additions.json` and `problems.json` (new), `scripts/e2e-server.ts` (the mode `--problem-selection`), `src/e2e-server.modes.test.ts` (when it lists the modes), `tests/e2e-urls.ts`, `playwright.config.ts` (the project `problem-selection`), `tests/problem-selection.guide.spec.ts` (new), `README.md` (the mode and the project); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (a new section "A row goes to its thing", apart from the sections of #1636 to #1639: the steps of step 3 as actions with the rows of the sources that merged, and their results), `nodejs/wishem/docs/designer-guide.md` (a row goes to its thing; the marks); `.changeset/1640-06-workbench-app-problem-selection-guide.md`, and one changeset for the patch of `@thrashplay/wishem`, `@thrashplay/wishem-three-renderers`, and `@thrashplay/wishem-docs-check`
Interfaces: consumes each part of Tasks 1 to 5.

- [x] 6.1 Write the test of `Workbench.problems` first (a started workbench gives the list of the construct; `set` shows in the part). Show the failing run, then add the member.
- [x] 6.2 Add the fixture, the mode, and the project. Write `tests/problem-selection.guide.spec.ts` with steps 1 to 10 of step 3 (grant the permission `clipboard-read` to the context for step 7). Run it once with the call `onGoTo` removed from `Page`, show the failing run, and restore it.
- [x] 6.3 Run the project five times (3 plain, 2 with `under-load.mjs`) and give the result lines. Run the projects `problems`, `type-panel`, `product`, and `workbench` once.
- [x] 6.4 Write the section of the guide of the milestone and the text of the designer guide. Do each step of the guide on the branch, and write the real result after each step. Run lint and test of `@thrashplay/wishem-workbench-app` and test of `@thrashplay/wishem-docs-check` with `heavy.mjs`.

## Workflow follow-up

- The final review runs build, typecheck, and test with the filter `...<package>` for `ui` and `workbench-app`, `test:ui` of `workbench-app` (the projects `style-guide`, `problem-selection`, `problems`, `type-panel`, `product`, and `workbench`), `render.mjs --check`, and the steps of the test guide.
- Before the merge, update the branch from `main`. For each change of "Open work in the same files" (design-record.md) that merged first, check the rows of its source in step 3 of the guide of the milestone.
- Archive the change, then finish the branch with `superpowers:finishing-a-development-branch`.
