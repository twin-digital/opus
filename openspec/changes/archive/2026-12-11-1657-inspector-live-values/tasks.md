# Tasks

## Task 1: The field row with a live value

Read: "Context", D2, D4, D5, "Interfaces", "UI"; spec wishem/workbench/product-panel "The shown value of a row" and "A row shows the saved value when the live value is different" and "A row keeps the live value on request" and "The names of the live value and the saved value" and "A row shows the state of its change" and "The value of a row after the outcome of a change" and "Escape restores the value" and "A change of the value while the designer types" and "A text field with no focus shows the value of the model".

Files: `nodejs/wishem/workbench-app/src/components/live-values.ts`, `nodejs/wishem/workbench-app/src/components/live-values.test.ts`, `nodejs/wishem/workbench-app/src/components/FieldRow.tsx`, `nodejs/wishem/workbench-app/src/components/FieldRow.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx` (or the specimen file of `FieldRow`), the screenshot baselines of the style guide
Interfaces: produces `liveRow`, `savedText`, `LiveRow`, `SavedTextContext`; the props `saved` and `onKeepLive` of `FieldRow`

- [x] 1.1 Add `liveRow` and `savedText` with a unit test for each row of the table of D5, for equal values, for different values, and for a missing live component; verify a failing run first, then `vitest run src/components/live-values.test.ts` passes
- [x] 1.2 Add the props `saved` and `onKeepLive` to `FieldRow`: the line `Saved value: <text>`, the button `Keep live value of <label>`, the description `Live value` of the control, and the states `Saving` and `not-saved` of a keep; verify the tests of `FieldRow.test.tsx` for the press, the refusal, the focus after an accepted keep, a draft that a new live value does not replace, Escape during a run that shows the live value, a test that `toHaveAccessibleDescription` of the control holds `Live value` and `Saved value: 0`, a test that the name of the button is `Keep live value of count`, and a row with no `saved` that is the same as before
- [x] 1.3 Add the style guide specimens of the field row with a different live value (`number`, `string`, `boolean`, `reference-list`), while a keep waits, and after a refused keep; update the screenshot baselines; verify the screenshot test and the axe test of the section pass in light and dark

## Task 2: The run mark and the live values in the panel and the inspector

Read: D2, D6, "Interfaces", "UI"; spec wishem/workbench/product-panel "The run mark shows during a run" and "The inspector shows the saved values with no run" and "The inspector shows the live values during a run".

Files: `nodejs/wishem/workbench-app/src/components/EntityInspector.tsx`, `nodejs/wishem/workbench-app/src/components/EntityInspector.test.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`, the screenshot baselines of the style guide
Interfaces: consumes `liveRow` and the props `saved` and `onKeepLive` of `FieldRow` (Task 1); produces the props `live`, `run`, and `onKeepLive` of `EntityInspector` and `ProductPanel`

- [x] 2.1 Add the props `live`, `run`, and `onKeepLive` to `EntityInspector`: `liveRow` for each row, the border `border-s-4 border-info` with `run`; verify tests for a live value, a component that the live model does not hold, and an inspector with no `live` that is the same as before
- [x] 2.2 Add the props `live`, `run`, and `onKeepLive` to `ProductPanel`: the callout `info` above the list with the texts of D6, and `live` (the live values of the selected entity by component ID) passed to `EntityInspector`; with `source` `workbench`, no mark and no live value; verify tests for `running`, `paused`, no `run`, and the source `workbench`
- [x] 2.3 Add the style guide specimens of the product panel with the mark `Running` and with the mark `Paused`, with one row that shows `Saved value`; update the screenshot baselines; verify the screenshot test and the axe test of the section pass in light and dark

## Task 3: The live values from the stage link

Read: D1, D3, D4, "Interfaces", "Risks / Trade-offs", "Architecture and README"; spec wishem/workbench/product-panel "The inspector shows the live values during a run" and "An edit during a run changes the saved model and the game" and "A row keeps the live value on request" and "The inspector shows the saved values with no run" and "The parts that the product panel reads" and "The use of each part of the product panel" and "The select Model selects the model of the panel".

Files: `nodejs/wishem/workbench-app/src/tools/ProductTool.tsx`, a new test file `nodejs/wishem/workbench-app/src/tools/ProductTool.live.test.tsx`, `nodejs/wishem/docs/architecture/README.md`, `nodejs/wishem/docs/architecture/render.mjs`, `nodejs/wishem/docs/architecture/components-page-light.svg`, `nodejs/wishem/docs/architecture/components-page-dark.svg`, `nodejs/wishem/workbench-app/README.md`
Interfaces: consumes `runState` (`tools/run-state.ts`), `stagePortOf` and `NO_PORT` (`tools/script-fault.ts`), and the props `live`, `run`, and `onKeepLive` of `ProductPanel` (Task 2)

- [x] 3.1 Read the entry `play` of the part `constructs` and the part `store` of the stage link in `ProductTool`; give `live` (only the components of the selected entity, with `useMemo` on the part and the selection) and `run` to `ProductPanel` only for the status `Running` or `Paused` with the source `product` and a port from `stagePortOf(stage)`; verify tests for `Running`, `Paused`, `Starting`, `Failed`, `Stopped` with a `down` link that keeps a part `store`, `Running` with a `connecting` link with no port, and the source `workbench`; an asset selected in the run mode gets no `live` and its rows show the saved values
- [x] 3.2 Verify with a test that a new part `store` (a tick, a `Step`, a `Step back`) changes the row, and that a commit during a run sends one `product/set-field` input. For `Step` and `Step back`: the part `store` holds count N after more than 10 ticks, `Step` gives N+1, the test checks that N is not N+1, and `Step back` gives N again
- [x] 3.3 Send `product/set-field` with the live value, or `product/clear-field` for no live value, from `onKeepLive`; verify a test for each input and for a refused input
- [x] 3.4 Add the texts of "Architecture and README" of the design to the architecture README, `render.mjs`, and the README of `workbench-app`; run `node nodejs/wishem/docs/architecture/render.mjs`; verify `node nodejs/wishem/docs/architecture/render.mjs --check` passes

## Task 4: The guide test and the test guide

Read: "The test guide", D1, D4, D6; spec wishem/workbench/product-panel (all).

Files: a new guide test `nodejs/wishem/workbench-app/tests/live-values.guide.spec.ts`, `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`
Interfaces: consumes the page of Tasks 1 to 3; the sample product and its script `Count`

- [x] 4.1 Add the guide test with the sample product, after the pattern of `tests/run.guide.spec.ts` (its own product folder, the input `constructs` to stop `play` after each test): after Run, the live count and `Saved value: 0` in one second after the first count on the stage; the mark while it runs and while it is paused; pause after more than 10 ticks with count N, `Step` gives N+1, the test checks that N is not N+1, and `Step back` gives N; an edit of `color` reaches the stage and `state.json` and stays after Stop; `Keep live value` writes the live count to `state.json`; after Stop no mark and the saved count; `toHaveAccessibleDescription` of the control of `count` holds `Live value` and `Saved value: 0`, and the button has the name `Keep live value of count`; axe with no violation while the mark shows. Each wait has its own limit, at least 3 times the expected time and less than the test timeout (for example 3 s for the 1 s row check; `test.setTimeout(120_000)` as in `run.guide.spec.ts`). The `afterEach` stops `play` also after a failure. Verify a failing run first, then the test passes, then run the file 5 times with no failure
- [x] 4.2 Add the section of the test guide from "The test guide" of the design; verify each step against the running workbench once
