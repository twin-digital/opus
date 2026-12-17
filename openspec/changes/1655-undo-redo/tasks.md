# Tasks

Write each test first and show the failing run. A task with real processes or a browser follows "Rules of the tests" of the design, and its report has the result line of each of the 5 runs. Run heavy commands as `node nodejs/wishem/docs/flow-scripts/heavy.mjs <command>` (exit 75: try again, at most 40 times; 124: stop). A server that you start yourself uses no port of `docs/flow/ports.md` and no port from 4771 to 4773. Before a task edits a file of "Open work in the same files" (design-record.md), merge `main` and keep the behavior of each change that merged first. Add one changeset for each distinct change, with each dependent that `check-change.mjs` names. Report each finding outside the task and do not correct it.

Order: Task 1, then Task 2 and Task 3, then Task 4. Task 5 can run at any time. Task 6 needs Task 4 and Task 5. Task 5 and Task 6 need a UI test run.

## Task 1: The mark of an undo rewind

Read: design.md "Context", D1, D8, "Interfaces"; spec `wishem/hub/record` "A rewind can carry the mark of an undo control"; spec `wishem/agent/agent-subsystem` "The rewind of a wish undo carries the undo mark"

Files: `hub`: `src/types.ts` (`RewindPayload`, `RewindMark`), `src/names.ts` (`hubInputs.rewind`), `src/hub.ts` (the check in `rewind()`), `src/index.ts`, `src/hub.rewind.test.ts`, `README.md` (the mark); `agent`: `src/runner/attach.ts` (`handleUndo`), `src/runner/attach.test.ts` (or the test file of the wish undo); `.changeset/1655-hub-rewind-mark.md`, `.changeset/1655-agent-wish-undo-mark.md`
Interfaces: produces `RewindMark` and `hubInputs.rewind(seq, mark?)` (Task 2 and Task 4 use them).

- [ ] 1.1 Write the tests of the hub first: each scenario of the requirement, a mark with `redo` after `lastSeq`, a `redo` with `step: 'redo'`, and a replay of a record with marks. Show the failing run, then write D1. Verify: `hub.rewind.test.ts` and each other test of `hub` pass.
- [ ] 1.2 Write the test of the wish undo first, with an in-process hub and the fake adapter of the existing runner tests: the rewind of `agent/undo` has `step: 'undo'` and `redo: <seq of agent/undo> - 1`; a rewind to that target with `step: 'redo'` gives the entry with no `undone`, the file of the wish back, and a second `agent/undo` is accepted. Show the failing run, then write D8.
- [ ] 1.3 Update the README of `hub`. Add the two changesets (minor of `@thrashplay/wishem-hub`; patch of `@thrashplay/wishem-agent`). Run build, typecheck, lint, and test of `hub` and `agent` with `heavy.mjs` (one package for each command).

## Task 2: The step walk and the redo walk

Read: design.md "Context", D2, D3, D4, "Interfaces"; spec `wishem/workbench/change-undo` "The limits of a change step", "The last step", "The limit of the undo", "A wish is one step", "A group of inputs is one step", "The redo step"

Files: `agent`: `src/changes/classes.ts` (new: `stepClass`), `src/changes/classes.test.ts` (new), `src/changes/last-step.ts` (the new walk), `src/changes/last-step.test.ts` (rewrite), `src/changes/next-step.ts` (new), `src/changes/next-step.test.ts` (new), `src/changes/index.ts`
Interfaces: consumes `RewindMark` of Task 1 and `liveInputs`, `laterChanges` of `src/runner/undo.ts`. Produces `stepClass`, `StepClass`, `StepLimit`, `FoundStep`, `lastStep`, `nextStep` (Task 3 and Task 4 use them).

- [ ] 2.1 Write `classes.test.ts` first: each row of the table of D2, an input of `reconciler` (`undefined`), `packages/lock` and `packages/report` (quiet). Show the failing run, then write `classes.ts`.
- [ ] 2.2 Write `last-step.test.ts` first, with `RecordedInput` lists: each scenario of the requirements of "Read"; each rule of D3, each with its own test; a stop inside a closed group (part of the step); a live `hub/rewind` between the marks of a group (the last input only); two groups of one source; a group of another source around the step; an open group of another source (no effect); the two FR-M2 cases of #2070 (two saves of `files`; a rewind between two saves of one source). Show the failing run, then write the walk.
- [ ] 2.3 Write `next-step.test.ts` first: an undo rewind (gives `next`); a redo rewind over an undo rewind (gives the earlier undo); three undos and three redos (each `next` in order, then none); a change input, `agent/wish`, `constructs/stop`, `constructs/rewind`, and an unmarked rewind after the undo rewind (none); `agent/report` and `changes/report` after it (skipped); a `redo` before the record start (none); a wish undo rewind of the agent runner. Show the failing run, then write `next-step.ts`.
- [ ] 2.4 Run typecheck, lint, and the three test files of `agent` with `heavy.mjs`.

## Task 3: The labels of a step

Read: design.md D5, "Interfaces"; spec `wishem/workbench/change-undo` "The last step", "A wish is one step"

Files: `agent`: `src/changes/step-label.ts` (new: `createNames`, `StepNames`), `src/changes/step-label.test.ts` (new), `src/changes/index.ts`
Interfaces: consumes `FoundStep` of Task 2 and `nameOf` of `@thrashplay/wishem-core`. Produces `createNames` (Task 4 uses it).

- [ ] 3.1 Write `step-label.test.ts` first: one test for each row of the table of D5, for the parts `store` and `product`; a removal after `see` of the state before it (the name); a removal with no earlier `see` (the noun); a name of 30 characters (cut at 24 with `…`); a group with and with no label; a wish step (`wish "<text>"`). Show the failing run, then write the module.
- [ ] 3.2 Run typecheck, lint, and the test file with `heavy.mjs`.

## Task 4: The subsystem, the runner, and the redo

Read: design.md D6, D7, "Interfaces", "Data model", "The flow", "Failure modes", "Examples", "Rules of the tests", "The test guide"; spec `wishem/workbench/change-undo` "The undo of the last change", "The refusals of the runner", "The redo step", "The redo of the next change", "A group of inputs is one step"

Files: `agent`: `src/changes/change-list.ts`, `src/changes/change-list.test.ts`, `src/changes/attach.ts`, `src/changes/attach.test.ts`, `src/changes/index.ts`, `src/index.ts`, `README.md` (the part `changes`, its four inputs, and the runner); `workbench-app`: `src/start.change-undo.guide.test.ts`; `nodejs/wishem/docs/architecture/README.md` (the paragraph of the change runner at line 284: it also reports the redo step and sends one marked `hub/rewind` for `changes/redo`; no row of the container table and no alt text change, because no store, process, or command is new); `.changeset/1655-agent-changes-redo.md`
Interfaces: consumes Task 1, Task 2, and Task 3. Produces `ChangesPart`, `ChangeStep`, `RedoStep`, `ChangeAction`, `ChangesReport`, `changesInputs` (Task 6 uses them).

- [ ] 4.1 Write `change-list.test.ts` first: each refusal of D6 with its text and path; `changes/group` with each correct and each wrong form; a report `state` and a report `undo`/`redo` from `change-runner`; a report from another source (refused). Show the failing run, then write the subsystem.
- [ ] 4.2 Write `attach.test.ts` first, with an in-process hub with `createWishList`, `createChangeList`, a model subsystem for `product/` and `store/` inputs, and the input sources `files` and `page-0123456789abcdef-input`: `last`, `limit`, and `next` after each change; an undo rewinds to `first - 1` with the mark of D1; a redo rewinds to `next.target`; `x` 10, 20, 30 from the page, three undos give 10 and three redos give 30; a new change after an undo drops `next`; a group of the page is one step; a redo after a wish undo of the agent runner (the part `agent` with no `undone`); each refusal of D7; a pending action at the attach; `close` sends nothing after it. Each wait has a limit of 3 s. Show the failing run, then write D7.
- [ ] 4.3 Write the new cases of `start.change-undo.guide.test.ts` first, after its existing model, and change its existing cases to the part of D6: `x` from 10 to 20 from a page source, undo (`state.json` 10), redo (20); the same while the construct `play` runs (read the part of `play` as `start.live-values.guide.test.ts` does: `x` 10 after the undo); an added entity, undo (not in `state.json`); a code save through `/@wishem/code/save` (as `start.code-save.test.ts` does), undo (the text before); three changes 10, 20, 30, three undos, three redos. Limits: the start 20 s (expected 4 s), each wait 10 s (under 3 s), the test 120 s. Show the failing run. Run it 5 times (3 plain, 2 with `under-load.mjs`) and give each result line.
- [ ] 4.4 Update the README of `agent` and the paragraph of the architecture document. Add the changeset (major of `@thrashplay/wishem-agent`: the part `changes` has a new form, with the redo). Run build, typecheck, lint, and test of `agent`, and typecheck and lint of `workbench-app`, with `heavy.mjs`.

## Task 5: The undo bar with Undo and Redo

Read: design.md "Interfaces", "UI", "Examples", "The test guide"; spec `wishem/design-system/component-catalog` "The undo bar", "The other states of the undo bar"

Files: `workbench-app`: `src/components/UndoBar.tsx`, `src/components/UndoBar.test.tsx`, `src/style-guide/sections/components/UndoBarSpecimens.tsx`, `src/components/state-contrast.test.ts` (a row for each text tone of the bar when the file lists the bar), `tests/style-guide.spec.ts` (the group `undo-bar`, with a narrow case), `tests/__screenshots__/components-undo-bar-{light,dark}.png` (from the CI run), `README.md` (the component); `.changeset/1655-workbench-app-undo-bar.md`
Interfaces: produces `UndoBar` and `UndoBarProps` of "Interfaces" (Task 6 uses them).

- [ ] 5.1 Write `UndoBar.test.tsx` first: each state of "UI" (the button names, enabled or disabled, the loading state of the pressed button, the line and its tone); a press of each button calls its handler one time; `aria-keyshortcuts` of each button; the live region holds the lines; the section has the label `Changes`. Show the failing run, then write the component.
- [ ] 5.2 Replace the specimens "Undo bar" with the states of the requirement, and two labels of 40 characters in a narrow case. Run `test:ui --project=style-guide --grep "undo-bar"` (axe, light and dark) when the brief gives a UI test run. The baselines come from the CI run of the pull request.
- [ ] 5.3 Update the README. Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and the test file with `heavy.mjs`.

## Task 6: The page, the keys, the groups, and the guides

Read: design.md D9, "Interfaces", "UI", "Examples", "Rules of the tests", "The test guide", "Open owner decisions"; spec `wishem/workbench/change-undo` "The bar Changes of the page", "The undo of the page", "The lines and the focus of the bar", "The keys of undo and redo", "A group of inputs is one step", "The test guide gives the undo of a hand edit", "The test guide of the milestone gives undo and redo"

Files: `workbench-app`: `src/tools/undo-keys.ts` (new), `src/tools/undo-keys.test.ts` (new), `src/tools/run-keys.ts` (import `takesText`), `src/tools/ChangeUndoTool.tsx`, `src/tools/ChangeUndoTool.test.tsx`, `src/tools/pipeline-host.ts` (`runGroupedPlan`), `src/tools/pipeline-host.test.ts`, `src/tools/ProductTool.tsx` and `src/tools/ImageTabTool.tsx` (each `runPlan` call), `tests/undo-keys.guide.spec.ts` (new), `tests/asset-actions.guide.spec.ts`, `tests/new-code.guide.spec.ts`, `tests/scope-stage-styles.guide.spec.ts` (the new button names and lines), `README.md`; docs: `nodejs/wishem/docs/milestones/manual-game-creation-r1.md` (the section "Undo and redo" and its part "as a program"; the button names at lines 782 and 1265), `nodejs/wishem/docs/milestones/assets.md` (section 4: `Undo: set image`), `nodejs/wishem/docs/designer-guide.md` (the section "Undo" and each `Undo last change`), `nodejs/wishem/agent/README.md` (the sentence of `Undo last change` at line 485); `.changeset/1655-workbench-app-undo-redo-page.md`
Interfaces: consumes `UndoBar` of Task 5, `changesInputs`, `ChangesPart` of Task 4, and `agentInputs` of `@thrashplay/wishem-agent`.

- [ ] 6.1 Write `undo-keys.test.ts` first: each key of D9 and each modifier that gives none; a key in an `input`, a `textarea`, a `select`, a `contentEditable` element, and a button in `[role="dialog"]` (no call, no `preventDefault`); a key on the body (one call, `preventDefault`); a repeat (no call). Show the failing run, then write the module and import `takesText` in `run-keys.ts`. Verify: `run-keys.test.ts` passes.
- [ ] 6.2 Write `ChangeUndoTool.test.tsx` first, with a fake port and input: each scenario of the requirements of "Read"; a wish step sends `agent/undo` and reads `agent.undo`; Ctrl+Z and Ctrl+Shift+Z send one input each; a key while busy or disabled sends nothing; the done line and the refusal line of each kind; the focus after a done press and after a key. Show the failing run, then write the tool.
- [ ] 6.3 Write the test of `runGroupedPlan` first: the marks around a plan of two inputs, none for one input, the close mark after a refused input, a refused mark does not stop the plan. Show the failing run, then write it and use it in `ProductTool.tsx` and `ImageTabTool.tsx` with the name of each action.
- [ ] 6.4 Write `tests/undo-keys.guide.spec.ts`, after the model of `tests/new-code.guide.spec.ts`: change `x` from 10 to 20, focus out of the box, Ctrl+Z (the inspector and the part show 10), Ctrl+Shift+Z (20), Ctrl+Y after another undo (20); Ctrl+Z in the box changes only its text and the part `changes` gets no `action`; a new change after an undo disables `Redo`. Update the three existing specs to the new names. Run each changed spec when the brief gives a UI test run, 5 times for the new spec (3 plain, 2 with `under-load.mjs`).
- [ ] 6.5 Write the section "Undo and redo" of the milestone guide (each step of AC 1 to 9 of #1655, with its result, and a part "as a program" with the tests of "The test guide"), the edits of `assets.md`, the designer guide, and the two READMEs. Add the changeset (minor of `@thrashplay/wishem-workbench-app`). Run typecheck, lint, and test of `workbench-app` with `heavy.mjs` (divide the test run by file groups when it is longer than 150 s).
