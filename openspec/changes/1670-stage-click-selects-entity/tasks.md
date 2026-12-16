# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for `@thrashplay/wishem-workbench-app`. Use no port from 4771 to 4773 and no port of `nodejs/wishem/docs/flow/ports.md`. Commit and push with `--no-verify`. Follow the rules of `@thrashplay/wishem-lint-rules`: each doc comment on more than one line, each inline comment on one line, no fixed wait, and the time limits of each test below its timeout. Run each UI test only when the lead agent gives the one UI test run. Add the changesets that each task names. Task 1 also adds the changeset of the dependents of "Package Impact".

Order: Task 1, then Task 2, then Task 3. Task 2 needs Task 1. Task 3 needs Task 2.

## Task 1: The stage frame picks an entity and draws the outline

Read: design.md "Context", D1, D2, D3, D4, "Interfaces", "UI", "Package Impact", "Tests and fixtures"; spec `wishem/workbench/stage` "Alt+click on the stage selects the entity of a view", "Alt+click is not an input of the game", "A click with no key selects nothing on the stage", "The outline does not change the picture"; spec `wishem/design-system/component-catalog` "The stage frame shows the outline of the selected entity", "The run controls are in the style guide"

Files: `workbench-app`: `src/components/StageFrame.tsx`, `src/components/StageFrame.test.tsx`, `src/style-guide/sections/components/RunControls.tsx`, the screenshot baselines of the style guide; `.changeset/1670-01-stage-pick-outline.md`, `.changeset/1670-01-dependents.md`
Interfaces: produces the props `onPick?: (entity: string) => void` and `outline?: string` of `StageFrameProps`, the attributes `data-stage-outline` (the layer) and `data-outline-ring` (each ring). Task 2 and Task 3 use them.

- [ ] 1.1 Write the tests of D3 first in `StageFrame.test.tsx` (see "Tests and fixtures": a native listener, a React `onClick`, and a React `onClickCapture` of a view get no event of an Alt press; `onPick` gets the entity, the held entity for a held wrapper, and nothing on a free place; the focus stays; a press with no Alt reaches the view and the focus rule of #1643 still runs; no `onPick` gives no listener; a `dblclick` with Alt is stopped; a new `onPick` function adds no second listener; the listeners go at unmount and when the frame shows a message). Show the failing run. Write D1 and D3 in `StageFrame.tsx`. Verify: the new tests and each other test of `StageFrame` and `RunTool` pass.
- [ ] 1.2 Write the tests of D4 first (two wrappers of one ID give two rings at the stubbed rectangles minus the box; a scaled picture uses the scaled rectangles as given; a moved rectangle moves its ring in the next frame; a change under 0.5 pixel sets no state; no `outline` gives no ring and no loop; a ring move starts no `fit`; the layer is `aria-hidden` and has `pointer-events-none`; the box size and the picture size are the same with and with no `outline`). Show the failing run. Write D4 and update the doc comment of `StageFrame`. Verify: the tests pass.
- [ ] 1.3 Add the specimens "Stage, the outline of a selected entity" (a picture with two marked views of one entity and a third view of a different entity, the outline on the first entity) and "Stage, the outline in a scaled picture" in light and dark. Run the axe tests of the style guide. Verify: they pass. Take the screenshot baselines from the CI run of the pull request.
- [ ] 1.4 Write the changeset `1670-01-stage-pick-outline.md` (minor of `@thrashplay/wishem-workbench-app`) and the changeset `1670-01-dependents.md` (patch of each dependent of "Package Impact", one line: the installed workbench selects an entity on the stage). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` pass.

## Task 2: The page selects the picked entity and keeps the outline setting

Read: design.md "Context", D5, D6, "Interfaces", "UI", "Package Impact", "Tests and fixtures", "Open work in the same files"; spec `wishem/workbench/product-panel` "A selection from the stage selects the entity in the product panel"; spec `wishem/workbench/stage` "The stage outlines the views of the selected entity", "The toggle Selection outline"; spec `wishem/workbench/page-layout` "The page keeps the state of Selection outline"; spec `wishem/design-system/component-catalog` "The stage controls", "The style guide shows the layout controls"

Files: `workbench-app`: `src/tools/RunTool.tsx`, `src/tools/RunTool.test.tsx`, `src/tools/ProductTool.tsx`, `src/tools/ProductTool.test.tsx`, `src/Page.tsx`, `src/Page.test.tsx`, `src/layout-store.ts`, `src/layout-store.test.ts`, `src/components/StageControls.tsx` (new), `src/components/StageControls.test.tsx` (new), `src/style-guide/sections/components/LayoutSpecimens.tsx`, the screenshot baselines of the style guide; `.changeset/1670-02-page-stage-selection.md`
Interfaces: consumes `onPick` and `outline` of `StageFrame` (Task 1). Produces `RunToolProps.outline` and `RunToolProps.onPick`, `ProductToolProps.pick`, `PageLayout.hideOutline`, and `StageControls`.

Merge `main` before this task starts (see "Open work in the same files").

- [ ] 2.1 Write the tests first: `layout-store` (`hideOutline` is `false` with no field and with a field of the wrong type, and is stored); `StageControls` (the row with and with no `larger`, the toggle name `Selection outline` and `aria-pressed`, the hint text, the report of the other state); `RunTool` (it gives `outline` and `onPick` to the frame of the picture, and no listener with a message); `ProductTool` (a new `pick.n` selects the entity with the source `product` from `workbench`, scrolls its row with `block: 'nearest'`, moves no focus, and the same `n` again does nothing). Show the failing run. Write D5 (`RunTool`, `ProductTool`) and D6. Verify: the tests pass.
- [ ] 2.2 Write the tests of `Page` first: a pick selects the tab `Game`; a pick with an open component type panel with text that is not saved shows `Leave with text that is not saved?`, and `Leave` selects the entity and `Cancel` keeps the panel; a pick of an ID that the product does not hold changes nothing; the outline of `RunTool` is the product entity of the selection, and no value with `hideOutline`, with an asset, and with a workbench entity; the toggle writes `hideOutline`. Show the failing run. Write the part of D5 in `Page.tsx` and draw `StageControls` in `Content`. Verify: the tests and each other test of `Page` pass. Report each existing test that changed, with its reason.
- [ ] 2.3 Add the specimens "Stage controls" (wide, outline on) and "Stage controls, outline off" (narrow, no `Larger stage`) in light and dark. Run the axe tests of the style guide. Verify: they pass, and the specimen "Larger stage, pressed" does not change. Take the screenshot baselines from the CI run of the pull request.
- [ ] 2.4 Write the changeset (minor of `@thrashplay/wishem-workbench-app`). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` pass.

## Task 3: The browser test of the selection and the test guide

Read: design.md "Context", D2, D3, D4, D5, D6, "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/workbench/stage` "Alt+click on the stage selects the entity of a view", "Alt+click is not an input of the game", "A click with no key selects nothing on the stage", "The stage outlines the views of the selected entity", "The outline does not change the picture", "The toggle Selection outline"; spec `wishem/workbench/product-panel` "A selection from the stage selects the entity in the product panel"; spec `wishem/workbench/page-layout` "The page keeps the state of Selection outline"

Files: `workbench-app`: `tests/fixtures/stage-select/` (new: `model/`, `scripts/`, `views/`), `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `tests/stage-select.guide.spec.ts` (new), `README.md` (the selection on the stage, the outline, and the mode `--stage-select`); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`; `.changeset/1670-03-stage-select-test.md`
Interfaces: consumes `data-stage-outline`, `data-outline-ring` (Task 1), `Selection outline` and the hint (Task 2), and `POSITION_TYPE_ID`, `POSITION_X_FIELD_ID`, `POSITION_Y_FIELD_ID` of `@thrashplay/wishem-core`.

Merge `main` before this task starts (see "Open work in the same files").

- [ ] 3.1 Write the fixture, the mode `--stage-select`, and `tests/stage-select.guide.spec.ts` with steps 1 to 7 of "The test guide" (serial mode, `test.setTimeout` from the count of waits, each wait with its own limit). Show a failing run of the spec with `onPick` of `RunTool` not given, and a failing run of the AC 2 step with the `stopImmediatePropagation` of the `click` step of D3 removed, and restore each.
- [ ] 3.2 Run the project `stage-select` 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command>`) and report the 5 result lines. Run the projects `stage-keys` and `stage-send` one time each, and report the result lines.
- [ ] 3.3 Do the steps of "The test guide" and report each result. Write the section of the test guide, the README text, and the changeset (patch of `@thrashplay/wishem-workbench-app`). Verify: build, typecheck, lint, test, and the `test:ui` project `stage-select` of `@thrashplay/wishem-workbench-app` pass.

## Workflow follow-up

- After the merge, `after-merge.mjs` adds `@thrashplay/wishem-workbench-app` to the break-test issues of the milestone `[WSH] Break-tests`.
- Sync the delta specs, archive the change, and finish the branch.
