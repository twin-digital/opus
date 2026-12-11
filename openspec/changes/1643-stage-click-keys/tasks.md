# Tasks

Each implementer writes each test before its code and shows the failing run. Run each build, lint, type check, and test with `node nodejs/wishem/docs/flow-scripts/heavy.mjs`, with a turbo filter for `@thrashplay/wishem-workbench-app`. Use no port from 4771 to 4773 and no port of `nodejs/wishem/docs/flow/ports.md`. Commit and push with `--no-verify`. Follow the rules of `@thrashplay/wishem-lint-rules`: each doc comment on more than one line, each inline comment on one line, no fixed wait, and the time limits of each test below its timeout. Run each UI test only when the lead agent gives the one UI test run. Add one changeset for each task, with each package of "Package Impact".

Order: Task 1, then Task 2. Task 2 needs Task 1.

## Task 1: The stage gives the keys to the game

Read: design.md "Context", D1, D2, D3, D4, "UI", "Package Impact", "Tests and fixtures"; spec `wishem/workbench/stage` "A click on the stage gives the keys to the game with no input map", "The stage tells when no part of the game takes the keys", "The stage shows the focus look while the focus is in it", "A product with no input map works as before"; spec `wishem/design-system/component-catalog` "The stage frame", "The stage frame shows the focus look in each mode", "The run controls are in the style guide"

Files: `workbench-app`: `src/components/StageFrame.tsx`, `src/components/StageFrame.test.tsx`, `src/tools/RunTool.test.tsx` (only the tests of the D4 rule), `src/style-guide/sections/components/RunControls.tsx`, the screenshot baselines of the style guide; `.changeset/1643-01-stage-click-keys.md`
Interfaces: produces `KEYLESS_NOTE` (exported from `StageFrame.tsx`; Task 2 uses its text). `StageFrameProps` does not change.

- [x] 1.1 Write the tests first in `StageFrame.test.tsx`: each step of D1 (a free place with a button in the picture, and the `mousedown` has `defaultPrevented` true; two buttons, focus the second, move the focus outside the frame, a click on a free place gives the second button the focus; the second button removed gives the first one the focus; a click on a button and on a text box does not call `preventDefault` and keeps their focus; a click in an element with `tabindex="-1"` keeps its behavior; a `mousedown` that a view prevents, with the focus outside the frame, moves the focus into the picture; no element that takes the focus gives the frame the focus and the note; with the `needsStop` helper, `stop` true and no control, a click gives the frame the focus and the note, and the note stays after the next `update`; with `takesKeys` no click rule and no note), each `tabIndex` case of D4, and the `st-focus-within:` classes of D3 in each mode. Change the tests of `RunTool.test.tsx` that assert no `tabindex` with no map to the rule of D4, and report each one with its reason. Show the failing run.
- [x] 1.2 Write D1, D2, D3, and D4 in `StageFrame.tsx`, and update its doc comment. Verify: the tests of 1.1 and each other test of `StageFrame` and `RunTool` pass, and the input map tests of `RunTool.test.tsx` pass with no change (AC 6).
- [x] 1.3 Add the specimens "Stage, the game has the keys" and "Stage, no part of the game takes the keys" (see "UI") in light and dark. Update the baselines with the command of the style guide, and run the screenshot and axe tests of the style guide. Verify: they pass, and the baseline of "Stage, taking keys" does not change.
- [x] 1.4 Write the changeset (minor of `@thrashplay/wishem-workbench-app`, patch of each dependent that `check-change.mjs` names). Verify: build, typecheck, lint, and test of `@thrashplay/wishem-workbench-app` pass.

## Task 2: The browser test of the two products and the test guide

Read: design.md "Context", D1, D4, "Tests and fixtures", "The test guide", "Open work in the same files"; spec `wishem/workbench/stage` "A click on the stage gives the keys to the game with no input map", "The stage tells when no part of the game takes the keys", "The stage shows the focus look while the focus is in it"

Files: `workbench-app`: `tests/fixtures/stage-keys/RunnerA.tsx`, `tests/fixtures/stage-keys/RunnerB.tsx`, `scripts/e2e-server.ts`, `tests/e2e-urls.ts`, `playwright.config.ts`, `tests/stage-keys.guide.spec.ts`, `README.md` (the stage and the keys); `nodejs/wishem/docs/milestones/manual-game-creation-r1.md`; `.changeset/1643-02-stage-keys-test.md`
Interfaces: consumes `KEYLESS_NOTE` of Task 1 and the fixture `input-map` of `@thrashplay/wishem-sample-product` (`RUNNER_COMPONENT`, `X_FIELD`).

Merge `main` before this task starts (see "Open work in the same files").

- [x] 2.1 Write the two fixture views, the mode `--stage-keys`, and `tests/stage-keys.guide.spec.ts` with AC 1 to 5, 7, and 8 of the issue, the timing rules (serial mode with product B last, `test.setTimeout` from the count of waits, the measured follow time, and the restore of `RunnerA.tsx` in `finally`), the check that Run does not move the focus, and axe on the stage of product B with the note (see "Tests and fixtures"). Show a failing run with the `onMouseDown` rule of `StageFrame` removed, and a failing run of AC 8 with the `preventDefault` of `RunnerA.tsx` removed, and restore each.
- [x] 2.2 Run the project `stage-keys` 5 times (3 plain, 2 with `node nodejs/wishem/docs/flow-scripts/heavy.mjs node nodejs/wishem/docs/flow-scripts/under-load.mjs <command>`) and report the 5 result lines. Run the project `input-map` one time with steps 2 and 10 changed to the D4 rule (AC 6), and report the result line.
- [x] 2.3 Do the steps of "The test guide" and report each result. Write the section of the test guide, the README text, and the changeset (patch of `@thrashplay/wishem-workbench-app`). Verify: build, typecheck, lint, test, and `test:ui` of `@thrashplay/wishem-workbench-app` pass.

## Workflow follow-up

- Break-test `@thrashplay/wishem-workbench-app` (the packages `@thrashplay/wishem` and `@thrashplay/wishem-three-renderers` depend on it), scoped to `src/components/StageFrame.tsx`.
- Sync the delta specs, archive the change, and finish the branch.
