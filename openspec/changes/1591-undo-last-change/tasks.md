# Tasks

Write each test first and show the failing run. A task with real processes or a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Before a task edits a file of "Open work in the same files" (design-record.md), merge the code of each open change that merged first, and keep its behavior. Report each finding outside the task and do not correct it.

## Task 1: The rule of a change step

Read: design.md "Context", D2, "Interfaces"; spec `wishem/workbench/change-undo` "The last change that no wish made", "The limits of a change step", "A wish after a change step"

Files: `agent`: `src/runner/undo.ts` (export `itemsOf` and `isLaterType`), `src/changes/last-step.ts` (new), `src/changes/last-step.test.ts` (new), `src/changes/ids.ts` (new: `CHANGES_ID`, `CHANGE_RUNNER_ID`, `isPageSource`)
Interfaces: produces `lastStep`, `ChangeStep`, `isPageSource`, and the two IDs (Task 2 consumes them).

- [ ] 1.1 Write `last-step.test.ts` first, with `RecordedInput` lists: each scenario of the requirement; a step that starts at `startSeq + 1` and one that starts at `startSeq` (no step); a `hub/rewind` that is live (the walk follows `liveInputs`); `items` of a step with `bytes/add`, two `product/set-field`, and a `code/set-files` with two paths (each name one time, paths each one); a page source and a source `page-controls` that is not a page source; a `changes/report` between two inputs of `files` (both in the step); a page input between two inputs of `files` (only the second); a live `agent/wish`, `agent/report`, `agent/ask`, and `agent/undo` after `first - 1`, each alone (no step). Show the failing run, then write the module.
- [ ] 1.2 Run typecheck, lint, and the test file of `@thrashplay/wishem-agent` with `heavy.mjs`.

## Task 2: The subsystem changes and its runner

Read: design.md D1, D3, D4, "Interfaces", "The flow", "Failure modes", "Examples"; spec `wishem/workbench/change-undo` "The undo of the last change", "The refusals of the runner"

Files: `agent`: `src/changes/change-list.ts` (new: `createChangeList`, `changesInputs`, the part types), `src/changes/change-list.test.ts` (new), `src/changes/attach.ts` (new: `attachChangeUndo`), `src/changes/attach.test.ts` (new), `src/changes/index.ts` (new), `src/index.ts` (the exports), `README.md` (the part `changes`, its two inputs, and the runner, in the form of the table of `agent/undo`); `nodejs/wishem/docs/architecture/README.md` (one paragraph after the paragraph of the agent subsystem); `.changeset/1591-agent-change-undo.md` (the one changeset of Tasks 1 and 2)
Interfaces: consumes `lastStep` of Task 1. Produces `createChangeList`, `changesInputs`, `attachChangeUndo`, `ChangesPart`, `ChangeUndo`, `ChangesReport` (Tasks 3 and 5 consume them).

- [ ] 2.1 Write `change-list.test.ts` first: each refusal of D3 with its problem and path; a pending undo; `changes/report` from `change-runner` sets `last`; a report with kind `undo` sets `undo` to `{ seq, step, status, problem?, rewind? }` also when the part has no pending undo; from another source it is refused. Show the failing run, then write the subsystem.
- [ ] 2.2 Write `attach.test.ts` first, with an in-process hub that has the subsystems `agent` (`createWishList`) and `changes`, a model subsystem for `product/` inputs, and the input subsystems `files` and `page-0123456789abcdef-input`: `last` after the attach and after each change; an undo rewinds to `first - 1`, and after the rewind the part shows `undo` `{ seq, step, status: 'done', rewind }`; with `x` 1, then 2 from the page source, then 3 from `files`, the undo gives `x` 2 and a second undo gives `x` 1; an asset save with two holders of the same hash, sent from `files` in the order of `attachModelFolderStorage` (`bytes/add`, then each `product/set-field` with its own awaited submit, so that the `changes/report` of the runner comes between them), gives a step with `bytes/add` and both `product/set-field` inputs, and the undo restores both holders (`agent` has no dependency on `host-nodejs`; Task 3.1 covers the real storage); the refusals of D4 (a wish that runs before the test sends `changes/undo` (the wish starts before the step and sends no `agent/` input after `first - 1`), because D3 does not refuse on a running wish, a step that changed, a rewind that the hub refuses, a pending undo at the attach); a wish that ends with an `agent/report` after the step: `last` is empty and the entry stays ended; `close` ends the chain and sends nothing after it. Each wait has a limit of 3 s. Show the failing run, then write the runner.
- [ ] 2.3 Update the README of `agent`. Add the paragraph to `docs/architecture/README.md`: the change runner `attachChangeUndo` of `agent` attaches the input port `change-runner` and an output reader to the workbench hub, reads the record, reports the last change that no wish made in the part `changes`, and sends one `hub/rewind` for `changes/undo`. Add the changeset (minor of `@thrashplay/wishem-agent`). Run build, typecheck, lint, and test of `@thrashplay/wishem-agent` with `heavy.mjs`.

## Task 3: The workbench starts the runner

Read: design.md D4, "Failure modes", "Rules of the tests", "Step 3: the workbench"; spec `wishem/workbench/change-undo` "The undo of the last change"

Files: `workbench-app`: `scripts/start.ts` (add `createChangeList()` to `subsystems`, attach `attachChangeUndo` after the construct starts, close it before the construct closes and on each start failure after it), `src/start.change-undo.guide.test.ts` (new)
Interfaces: consumes `createChangeList`, `changesInputs`, and `attachChangeUndo` of Task 2.

- [ ] 3.1 Write `start.change-undo.guide.test.ts` first, after the model of `start.workbench-assets.guide.test.ts` (a project with two entities with a sprite of the same imported PNG, so two holders of the same hash, a link client for the inputs): a saved green image over `gem.png`, then `changes/undo` with the `seq` of `last`: `gem.png` has the red bytes, both entities hold the red hash, and the part `changes` shows `done`; a code file saved through `code/set-files` from a page source, then the undo: the file has its first text; a field set from a page source, then the undo: `state.json` has the old value. Limits: the start 20 s (expected 4 s), each wait 10 s (under 3 s), the test 90 s. Show the failing run, then change `start.ts`.
- [ ] 3.2 Run the new test 5 times (3 plain, 2 with `under-load.mjs`) and give each result line. Run typecheck and lint of `@thrashplay/wishem-workbench-app` with `heavy.mjs`.

## Task 4: The undo bar and its style guide

Read: design.md "Interfaces", "UI", "Step 5: the style guide"; spec `wishem/design-system/component-catalog` "The undo bar", "The other states of the undo bar"

Files: `workbench-app`: `src/components/UndoBar.tsx` (new), `src/components/UndoBar.test.tsx` (new), `src/style-guide/sections/components/UndoBarSpecimens.tsx` (new, and its entry in the components section), `tests/style-guide.spec.ts` (the group `undo-bar`, with a narrow case), `tests/__screenshots__/components-undo-bar-{light,dark}.png` (new), `README.md` (the component)
Interfaces: produces `UndoBar` and `UndoBarProps` (Task 5 consumes them).

- [ ] 4.1 Write `UndoBar.test.tsx` first: each state of "UI" (the line text, the button enabled or disabled, the loading state); a press calls `onUndo` one time; the live region holds the lines; the section has the label `Changes`. Show the failing run, then write the component.
- [ ] 4.2 Add the specimens "Undo bar" (a step, no step, `A wish runs.`, busy, a refusal line, five items). Make the screenshots with `test:ui:update --project=style-guide --grep "undo-bar"`, look at each image, and run `test:ui --project=style-guide --grep "undo-bar"` (screenshots and axe, light and dark). This task has the one UI test run when the brief names it.
- [ ] 4.3 Update the README. Run typecheck, lint, and the new test file with `heavy.mjs`.

## Task 5: The bar on the page and the guides

Read: design.md D3, "Interfaces", "UI", "Step 4: the test guide of the milestone"; spec `wishem/workbench/change-undo` "The bar Changes of the page", "The undo of the page", "The test guide gives the undo of a hand edit"

Files: `workbench-app`: `src/tools/ChangeUndoTool.tsx` (new), `src/tools/ChangeUndoTool.test.tsx` (new), `src/Page.tsx` (one line: `ChangeUndoTool` after `ScriptFault`), `src/Page.test.tsx` (the section shows only with the part `changes`), `README.md` (the tool); docs: `nodejs/wishem/docs/milestones/assets.md` (section 4), `nodejs/wishem/docs/designer-guide.md` (the button, next to `Undo last wish`); `.changeset/1591-workbench-app-change-undo.md` (the one changeset of Tasks 3, 4, and 5)
Interfaces: consumes `UndoBar` of Task 4, and `changesInputs` and `ChangesPart` of Task 2.

- [ ] 5.1 Write `ChangeUndoTool.test.tsx` first, with a fake port and input: each scenario of the requirement; `A wish runs.` for an entry `running` and `stopping`; `Not connected.` with no input; two presses send one input; a refusal of the input (`sendInput` outcome) and of the runner (`undo.status` `refused` with the `seq` of the own input) each show `Not undone. <problem>`; a part with `undo` `{ seq, step, status: 'done', rewind }` of the own input ends the busy state; a refusal of another page shows nothing; the focus after a done undo (button enabled, and section). Show the failing run, then write the tool and add it to `Page`.
- [ ] 5.2 Rewrite section 4 of `assets.md`: select `Undo last change` on the page of the workbench; the results of the guide stay; remove the known fault and the raw rewind. Add the button to `designer-guide.md`. Update the README.
- [ ] 5.3 Add the changeset (minor of `@thrashplay/wishem-workbench-app`: the runner in the start script, `UndoBar`, and `ChangeUndoTool`). Run typecheck, lint, and test of `@thrashplay/wishem-workbench-app` with `heavy.mjs` (divide the test run by file groups when it is longer than 150 s).
