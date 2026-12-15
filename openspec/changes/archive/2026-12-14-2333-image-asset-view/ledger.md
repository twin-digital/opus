# SDD ledger — plan: openspec/changes/2333-image-asset-view/tasks.md

Branch flow/2333-apply, stacked on 2332-apply (6bc144be2). Local commits only (GitHub credentials stalled).

## Pre-flight

- The plan fits the code of the branch, with two differences.
- Ruling: Task 1 also changes `workbench-app/scripts/start.ts` (the wiring of `importPlugin`) — the list of files does not name it, and the route cannot reach each byte storage without it — small rework if wrong.
- Ruling: the request with `store=workbench` also needs `name` — the spec says that each check of the route applies; the example of design.md omits `name` — Task 4 changes the view if wrong.

## Tasks

Task 1: complete (commits 6bc144be2..f2abcd63f, review approved; T1-I1 escalated)

- `copyBytes` of the page host rejects with `The page cannot copy bytes.`. No plan of this change copies bytes.
- The package tests ran in 4 shards. One unsharded run ended with exit code 124.
- For Task 4: the `File` view sends `name` with `store=workbench`. `paidSend` throws synchronously.
- Not pushed: the GitHub credentials are stalled.

## Rulings

- Ruling: T1-I1 is correct; the page reads the activation from a trusted click inside the body of the view while the click is dispatched (`viewClick`, Task 4) — D10 keeps the owner decision of Q4, only the mechanism changes — one page function to change if wrong.
- Ruling: the components that call an action (`StageList`, `AddStepMenu`, `ResultPanel`, `ImageTabPanel`, later `StagePanel`) get the plain prop `state: PipelineState`; `use-pipeline.ts` exports `usePipelineState` — each action needs the state, the plan says plain props and `run(plan)`, so this is the one reading — a prop to change if wrong.
- Ruling: the controls of a stage row are not children of the `listbox` `Stages`; CSS places them in their rows — ARIA permits no control in a `listbox`, and the design names the list and the controls only — markup change if wrong.
- Ruling: T6-C1 — the spec `image-tab.guide.spec.ts` runs in the existing project `tool-tabs`, which the CI part `workbench-a` runs; there is no project `image-tab` and no change of `ci.yaml` (R-003) (ruling agent) — a project and a CI entry to add if wrong.
- Ruling: T6-I1 — the `UI_MAP` entry `tool-tabs` names the spec and its sources; there is no entry `image-tab` (ruling agent) — a map entry to change if wrong.

## Progress

- Task 2: step 2.2 done (1d750ca61). Steps 2.1, 2.3, 2.4 open.
- For Task 4: the stages glob also needs `../../wishem-image-pipeline/stages/*` for the workbench archive layout; `Page.tsx` gives `PagePartsContext` to the image tab.
- Task 2: complete (commits 1d750ca61..1dcea2948, review clean after one fix round). The Playwright axe test was not run; no one has seen the layout in a browser.
- For Task 3: `StagePictures.tsx` exists without check boxes; `RunLine.tsx` and `use-plan-action.tsx` exist.
- For Task 4: key `StageList` and `ResultPanel` by asset; the list is 240 px wide.
- Task 3: complete (commits 15223580f..f16bb2a50, review clean, Minor findings only). The Playwright axe test was not run.
- For Task 4: `renderView` uses `guardViews`; `renderSetting` disables itself with no port; the image tab needs `relative [translate:0]`.
- Task 4: complete (commits c6c1732d4..df86e6092, review clean after one fix round). Not run: the Playwright axe test (4.4), and the look at the dependency view in each theme (4.5, no SVG renderer). The five-runs rule does not apply (jsdom).
- Ruling: after a close of the last image tab, the focus goes to `Packages` — the spec says "the tab at its place" — small change if wrong.
- Task 5: steps 5.1 to 5.4 done (commits a5e0a5600..93b1f1834); T5-I1 and T5-I2 fixed and re-reviewed. Not run: the Playwright axe test and the changed Playwright specs.
- Ruling: R1 — four MODIFIED requirements in three delta specs name `Add image`, so no main requirement names `Import images` after the archive (ruling agent) — a delta to change if wrong.
- Ruling: R2 — components that run an action get the plain prop `state: PipelineState | undefined` (ruling agent) — a prop to change if wrong.
- Ruling: R3 — the row controls are not children of the `listbox` `Stages` (ruling agent) — markup change if wrong.
- Ruling: R4 — after a close of the last image tab, the focus goes to `Packages` (ruling agent) — small change if wrong.
- Task 5: complete (commits a5e0a5600..6f2908465, T5-I3 fixed and re-reviewed). T5-M5: change 1448-import-audio-assets modifies the same requirements with `Import files`.

- Merge of origin/main: ecfdbddc1, no conflict (merge base 6bc144be2, so the code of #2332 is that of origin/main).
- Task 6: steps 6.1 to 6.4 done (commits ecfdbddc1..754ad92b5), five UI runs passed. 6.3: the code of 1907 is not on main, nothing changed. Review not passed (T6-C1, T6-I1).

- Task 6: T6-C1 and T6-I1 fixed as ruled. Next: the re-review of Task 6.
- Ruling: G1 — task 6.3 moves to issue #2399, and the change does not wait for #1907 (ruling agent) — a `Replace image` of a stepped image asset loses the picture if #1907 lands before #2399. G2 (READERS of check-change) is a separate pull request.
  Ruling: I1 fixed in this pull request (ruling-I1.txt)
