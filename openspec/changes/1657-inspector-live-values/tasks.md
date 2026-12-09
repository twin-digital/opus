# Tasks

## Task 1: The field row with a live value

Read: D2, D4, D5, "Interfaces", "UI"; spec wishem/workbench/product-panel "A row shows the saved value when the live value is different" and "A row keeps the live value on request" and "The names of the live value and the saved value" and "A row shows the state of its change" and "A change of the value while the designer types".

Files: `nodejs/wishem/workbench-app/src/components/live-values.ts`, `nodejs/wishem/workbench-app/src/components/live-values.test.ts`, `nodejs/wishem/workbench-app/src/components/FieldRow.tsx`, `nodejs/wishem/workbench-app/src/components/FieldRow.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx` (or the specimen file of `FieldRow`), the screenshot baselines of the style guide
Interfaces: produces `liveRow`, `savedText`, `LiveRow`, `SavedTextContext`; the props `saved` and `onKeepLive` of `FieldRow`

- [ ] 1.1 Add `liveRow` and `savedText` with a unit test for each row of the table of D5, for equal values, for different values, and for a missing live component; verify a failing run first, then `vitest run src/components/live-values.test.ts` passes
- [ ] 1.2 Add the props `saved` and `onKeepLive` to `FieldRow`: the line `Saved value: <text>`, the button `Keep live value of <label>`, the description `Live value` of the control, and the states `Saving` and `not-saved` of a keep; verify the tests of `FieldRow.test.tsx` for the press, the refusal, the focus after an accepted keep, a draft that a new live value does not replace, and a row with no `saved` that is the same as before
- [ ] 1.3 Add the style guide specimens of the field row with a different live value (`number`, `string`, `boolean`, `reference-list`), while a keep waits, and after a refused keep; update the screenshot baselines; verify the screenshot test and the axe test of the section pass in light and dark

## Task 2: The run mark and the live values in the panel and the inspector

Read: D2, D6, "Interfaces", "UI"; spec wishem/workbench/product-panel "The run mark shows during a run" and "The inspector shows the saved values with no run" and "The inspector shows the live values during a run".

Files: `nodejs/wishem/workbench-app/src/components/EntityInspector.tsx`, `nodejs/wishem/workbench-app/src/components/EntityInspector.test.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.tsx`, `nodejs/wishem/workbench-app/src/components/ProductPanel.test.tsx`, `nodejs/wishem/workbench-app/src/style-guide/sections/components/ProductPanelSpecimens.tsx`, the screenshot baselines of the style guide
Interfaces: consumes `liveRow` and the props `saved` and `onKeepLive` of `FieldRow` (Task 1); produces the props `live`, `run`, and `onKeepLive` of `EntityInspector` and `ProductPanel`

- [ ] 2.1 Add the props `live`, `run`, and `onKeepLive` to `EntityInspector`: `liveRow` for each row, the border `border-s-4 border-info` with `run`; verify tests for a live value, a component that the live model does not hold, and an inspector with no `live` that is the same as before
- [ ] 2.2 Add the props `live`, `run`, and `onKeepLive` to `ProductPanel`: the callout `info` above the list with the texts of D6, and the live values of the selected entity by component ID; with `source` `workbench`, no mark and no live value; verify tests for `running`, `paused`, no `run`, and the source `workbench`
- [ ] 2.3 Add the style guide specimens of the product panel with the mark `Running` and with the mark `Paused`, with one row that shows `Saved value`; update the screenshot baselines; verify the screenshot test and the axe test of the section pass in light and dark

## Task 3: The live values from the stage link

Read: D1, D3, D4, "Interfaces", "Risks / Trade-offs"; spec wishem/workbench/product-panel "The inspector shows the live values during a run" and "An edit during a run changes the saved model and the game" and "A row keeps the live value on request" and "The inspector shows the saved values with no run".

Files: `nodejs/wishem/workbench-app/src/tools/ProductTool.tsx`, a new test file `nodejs/wishem/workbench-app/src/tools/ProductTool.live.test.tsx`
Interfaces: consumes `runState` (`tools/run-state.ts`), `stagePortOf` and `NO_PORT` (`tools/script-fault.ts`), and the props `live`, `run`, and `onKeepLive` of `ProductPanel` (Task 2)

- [ ] 3.1 Read the entry `play` of the part `constructs` and the part `store` of the stage link in `ProductTool`; give `live` and `run` to `ProductPanel` only for the status `Running` or `Paused` with the source `product`; verify tests for `Running`, `Paused`, `Starting`, `Failed`, `Stopped` with a `down` link that keeps a part `store`, and the source `workbench`
- [ ] 3.2 Verify with a test that a new part `store` (a tick, a `Step`, a `Step back`) changes the row, and that a commit during a run sends one `product/set-field` input
- [ ] 3.3 Send `product/set-field` with the live value, or `product/clear-field` for no live value, from `onKeepLive`; verify a test for each input and for a refused input

## Task 4: The guide test and the test guide

Read: "The test guide", D1, D4, D6; spec wishem/workbench/product-panel (all).

Files: a new guide test `nodejs/wishem/workbench-app/tests/live-values.guide.spec.ts`, `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`
Interfaces: consumes the page of Tasks 1 to 3; the sample product and its script `Count`

- [ ] 4.1 Add the guide test with the sample product, after the pattern of `tests/run.guide.spec.ts` (its own product folder, the input `constructs` to stop `play` after each test): the live count and `Saved value: 0` in one second after Run; the mark while it runs and while it is paused; `Step` and `Step back` change the count; an edit of `color` reaches the stage and `state.json` and stays after Stop; `Keep live value` writes the live count to `state.json`; after Stop no mark and the saved count; axe with no violation while the mark shows; verify a failing run first, then the test passes
- [ ] 4.2 Add the section of the test guide from "The test guide" of the design; verify each step against the running workbench once
