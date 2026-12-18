# Tasks

Write each test first and show the failing run. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). Run no `test:ui` and no Playwright unless your brief gives you the UI test run. A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Report each finding outside the task and do not correct it.

## Task 1: The action of the zero state

Read: design.md D5, "Interfaces", "UI", "Package Impact"; spec `wishem/design-system/component-catalog` "The zero state can have an action", "The stage frame shows the action of its zero state"

Files: `ui`: `src/components/ZeroState.tsx`, `src/components/ZeroState.test.tsx`; `workbench-app`: `README.md`, `src/components/StageFrame.tsx`, `src/components/StageFrame.test.tsx`, `src/style-guide/sections/components/AppBarAndZeroState.tsx`; `.changeset/1673-01-zero-state-action.md`
Interfaces: produces `ZeroStateProps.action` and `StageFrameProps.action` (Task 2 and Task 3 consume them).

- [x] 1.1 Write the tests first: `ZeroState` with `action` shows the action after the text, inside the centered grid; with no `action`, the markup is the same as before (compare the HTML with the current output). `StageFrame` with `message` and `action` shows the action in the zero state; with a picture (children and no `message`), it shows no action. Show the failing run, then add the props (D5).
- [x] 1.2 Add the specimen "Zero state, an action" after "Zero state" in `AppBarAndZeroState.tsx`: `ZeroState` with the label `Stage`, the text `Nothing to show yet.`, and `<Button variant='maker'>Go to New component type</Button>`. Verify that `git diff` changes no screenshot baseline file; CI gives the new baselines.
- [x] 1.3 Change `ZeroState` (`label`, `message`) in workbench-app/README.md:1198 to name the prop `action` (an optional control after the text).
- [x] 1.4 Add the changeset (`@thrashplay/wishem-ui` minor: "The zero state shows an optional action below its text."). Run typecheck, lint, and test of `@thrashplay/wishem-ui` and of `@thrashplay/wishem-workbench-app` with `heavy.mjs`, one package for each command.

## Task 2: Go to New view of a type

Read: design.md D1, D2, D4, D6, "Interfaces", "UI", "Rules of the tests"; spec `wishem/workbench/stage` "The stage shows a state when it has no picture", "The zero state with no view names a type", "Go to New view opens the tab Code of the type"; spec `wishem/design-system/component-catalog` "The run controls are in the style guide"

Files: `workbench-app`: `src/tools/stage-next-step.ts` (new), `src/tools/stage-next-step.test.ts` (new), `src/components/StageFrame.tsx` (the texts of D4, `goToViewName`), `src/tools/RunTool.tsx`, `src/tools/RunTool.test.tsx`, `src/Page.tsx`, `src/Page.test.tsx`, `src/tools/ComponentTypeTool.tsx`, its tests, `src/components/ComponentTypePanel.tsx` (`data-new-view` when it is not there), `src/style-guide/sections/components/RunControls.tsx`; `nodejs/wishem/docs/designer-guide.md` (step 4 of the first steps: the stage names the next step and has a button for it); `.changeset/1673-02-go-to-new-view.md`
Interfaces: consumes `StageFrameProps.action` (Task 1); produces `viewTypeOf`, `goToViewName`, `RunToolProps.selected`, `RunToolProps.onGoToView`, `OpenType.origin: 'stage'`, `OpenType.code`, `ComponentTypeToolProps.code`. Task 3 adds `RunToolProps.onGoToNewType` next to `onGoToView`.

- [x] 2.1 Write `stage-next-step.test.ts` first: the first component with a product type wins; a component of an unknown type is skipped; with no entity, a workbench entity, an entity with no component, or an unknown entity ID, the first type in the order of `typeList` wins (`Image` before `Position`; a label in another case; two equal labels in the order of the IDs); a product with no type gives `undefined`. Show the failing run, then write `viewTypeOf`.
- [x] 2.2 Change `NO_VIEWS_MESSAGE` and `NO_TYPE_MESSAGE` to D4, and the expected texts of `RunTool.test.tsx`. Write `RunTool` tests first: with no views and types, the stage shows the maker button `Go to New view of <label>` with `data-stage-next`, and a press calls `onGoToView` with the type ID; a change of `selected` changes the name; with no `onGoToView`, there is no button; with a picture, there is no button. Show the failing run, then change `RunTool`.
- [x] 2.3 Write `Page.test.tsx` tests first: with the stage at no views, a press opens the region `Component type <label>` with the tab `Code` selected and the focus on `New view`; a type that has a view sidecar gets the focus on the tab `Code`; a press with the panel of the same type open on the tab `Wish` selects the tab `Code` and keeps the drafts; a press with a different panel with text that is not saved shows `Leave with text that is not saved?`, and `Cancel` keeps that panel; `Back to the product panel` moves the focus to `Go to New view of <label>`; a press while the tab `Packages` is selected selects the tab `Game`. Show the failing run, then change `Page` and `ComponentTypeTool` (D6).
- [x] 2.4 Give the specimen "Stage, no views" of `RunControls.tsx` the action `<Button variant='maker'>{goToViewName('Player')}</Button>`. Verify that `git diff` changes no screenshot baseline file.
- [x] 2.5 Change step 4 of the first steps of `docs/designer-guide.md`: when the game has no React view, the stage says so and has the button `Go to New view of <type>`, which opens the tab `Code` of the type, where `New view` is.
- [x] 2.6 Add the changeset (`@thrashplay/wishem-workbench-app` minor: "The stage of a product with no view has the button Go to New view of <type>, which opens the tab Code of the type."). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 3: Go to New component type

Read: design.md D2, D3, D7, "Interfaces", "UI"; spec `wishem/workbench/stage` "Go to New component type opens its form"; spec `wishem/design-system/component-catalog` "The run controls are in the style guide"

Files: `workbench-app`: `src/components/StageFrame.tsx` (`GO_TO_NEW_TYPE`), `src/tools/RunTool.tsx`, `src/tools/RunTool.test.tsx`, `src/Page.tsx`, `src/Page.test.tsx`, `src/tools/ProductTool.tsx`, its tests, `src/components/ProductPanel.tsx`, `src/components/ComponentTypeList.tsx`, `src/components/ComponentTypeList.test.tsx`, `src/components/NewTypeForm.tsx`, `src/style-guide/sections/components/RunControls.tsx`; `.changeset/1673-03-go-to-new-type.md`
Interfaces: consumes `StageFrameProps.action` (Task 1), `RunToolProps` and the focus effect of `Page` (Task 2); produces `RunToolProps.onGoToNewType`, `ProductToolProps.newTypeRequest`, `openNewType`, `NewTypeFormProps.openRequest`.

- [x] 3.1 Write tests first: `NewTypeForm` (through `ComponentTypeList.test.tsx`) opens the form and moves the focus to `Label` at a new `openRequest`, does nothing again for the same value, only moves the focus when the form is open, and does nothing with no `newType`. Show the failing run, then change `NewTypeForm`, `ComponentTypeList`, and `ProductPanel` (D7).
- [x] 3.2 Write `RunTool` tests first: with no type and no views, the stage shows `Go to New component type`, and a press calls `onGoToNewType`; with no `input`, the button is disabled. Show the failing run, then change `RunTool`.
- [x] 3.3 Write `Page.test.tsx` tests first: a press opens the form of `New component type` with the focus in `Label`; with the select `Model` at `Workbench (tools)`, a press sets it to `Game`; a press with an open panel with text that is not saved shows the check first; after `Create` with `Player`, the stage shows `Go to New view of Player`. Show the failing run, then change `Page` and `ProductTool` (D7).
- [x] 3.4 Give the specimen "Stage, no component type" of `RunControls.tsx` the action `<Button variant='maker'>{GO_TO_NEW_TYPE}</Button>`. Verify that `git diff` changes no screenshot baseline file.
- [x] 3.5 Add the changeset (`@thrashplay/wishem-workbench-app` minor: "The stage of a product with no component type has the button Go to New component type, which opens the form of New component type."). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The browser test and the test guide

Read: design.md "Rules of the tests", "The test guide"; spec `wishem/workbench/stage` "Go to New view opens the tab Code of the type", "The stage shows a state when it has no picture"; spec `wishem/design-system/component-catalog` "The run controls are in the style guide", "The zero state can have an action"

Files: `workbench-app`: `tests/new-code.guide.spec.ts`; `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`; the screenshot baselines of the groups `run` and `forms` from CI
Interfaces: consumes the buttons of Task 2 and Task 3.

- [x] 4.1 Add the test `step 0: the stage goes to New view of Player` at the start of `tests/new-code.guide.spec.ts`, as "Rules of the tests" says. It restores the start state of step 1 (Stop, `Stopped. Press Run to start the product.`, `Back to the product panel`). Change the header comment of tests/new-code.guide.spec.ts to `Steps 0 to 10`, and give step 0 its own `test.setTimeout` that is larger than the sum of the limits of its waits.
- [x] 4.2 Add the section "The stage names the next step" to the test guide of the milestone, after "Make a script and a view in the workbench", with the steps of "The test guide" of the design. Change `10 passed` of step 12 of "Make a script and a view in the workbench" to `11 passed`, and name step 0.
- [x] 4.3 The UI test run of the change. Only the agent whose brief gives the UI test run does this step; else stop and ask the lead agent. Run the project `new-code` 5 times (3 plain, 2 with `under-load.mjs`) and the project `style-guide` with `--grep "components-(run|forms)-"`, and give the result line of each run. Take the screenshot baselines of the changed specimens from the CI run of the pull request.

## Workflow follow-up

- Archive the change after the final review.
- Close the issue #1673 after the merge.
